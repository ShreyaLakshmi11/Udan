"use client";

import { useCallback, useEffect, useState } from "react";
import { getExercise, nameEn } from "@/lib/exercises";
import { displayName, saveDisplayName } from "@/lib/device";
import { loadRemoteHistory, loadRemoteSession } from "@/lib/historyApi";
import { loadHistory } from "@/lib/storage";
import { localDay, statsFrom } from "@/lib/gamify";
import ShareButton from "./ShareButton";
import StreakFlame from "./StreakFlame";
import CountUp from "./CountUp";
import Kinetic from "./Kinetic";
import Reveal from "./Reveal";

/**
 * The history screen. Server history first; if there is no database on this
 * deploy it shows the browser copy instead and says nothing alarming.
 */

interface Row {
  id: string;
  when: string;
  focus: string;
  sets: number;
  reps: number;
  minutes: number | null;
  exercises: { key: string; name: string; sets: number | null; reps: number }[];
  remote: boolean;
}

function exerciseName(key: string): string {
  const ex = getExercise(key);
  if (ex) return nameEn(ex);
  return key.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function prettyDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

function prettyTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export default function HistoryScreen({ onBack }: { onBack: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [remote, setRemote] = useState(false);
  const [name, setName] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ id: string; lines: { name: string; set: number; reps: number }[] } | null>(null);

  const localRows = useCallback((): Row[] => {
    return loadHistory()
      .slice()
      .reverse()
      .map((h) => ({
        id: "",
        when: h.date,
        focus: h.title_en,
        sets: h.totalSets,
        reps: h.totalReps,
        minutes: null,
        exercises: h.exercises.map((e) => ({ key: e.id, name: e.name_en, sets: null, reps: e.reps })),
        remote: false,
      }));
  }, []);

  useEffect(() => {
    let alive = true;
    setName(displayName());
    void (async () => {
      const result = await loadRemoteHistory();
      if (!alive) return;
      if (result.configured && result.sessions.length > 0) {
        setRemote(true);
        setRows(
          result.sessions.map((s) => ({
            id: s.id,
            when: s.finishedAt,
            focus: s.focus,
            sets: s.totalSets,
            reps: s.totalReps,
            minutes: Math.max(1, Math.round(s.durationSeconds / 60)),
            exercises: s.exercises.map((e) => ({
              key: e.exerciseKey,
              name: exerciseName(e.exerciseKey),
              sets: e.sets,
              reps: e.reps,
            })),
            remote: true,
          })),
        );
        if (result.user?.displayName) setName(result.user.displayName);
      } else {
        setRemote(result.configured);
        setRows(localRows());
      }
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [localRows]);

  async function toggle(id: string) {
    if (!id) return;
    if (openId === id) {
      setOpenId(null);
      setDetail(null);
      return;
    }
    setOpenId(id);
    setDetail(null);
    const one = await loadRemoteSession(id);
    if (!one) {
      setDetail({ id, lines: [] });
      return;
    }
    setDetail({
      id,
      lines: one.sets.map((s) => ({ name: exerciseName(s.exerciseKey), set: s.setIndex, reps: s.reps })),
    });
  }

  function commitName() {
    saveDisplayName(name);
    setEditingName(false);
  }

  const total = rows.reduce((n, r) => n + r.reps, 0);
  const stats = statsFrom(rows.map((r) => ({ date: localDay(r.when), sets: r.sets, reps: r.reps })));

  return (
    <div>
      <h1 className="screen-title"><Kinetic text="Your history" /></h1>
      <p className="screen-sub">
        {remote
          ? "Every finished session is saved on the server, tied to this device. No login, nothing to remember."
          : "Every finished session is saved on this device. Add a database on Vercel and the same list follows you across browsers."}
      </p>

      {rows.length > 0 && (
        <div className="score-card">
          <div className="score-card-row">
            <div>
              <div className="score-num"><CountUp to={stats.points} /></div>
              <div className="score-cap">POINTS</div>
            </div>
            <div>
              <div className="score-num">
                <StreakFlame streak={stats.streak} />
                {stats.streak}
              </div>
              <div className="score-cap">DAY STREAK</div>
            </div>
            <div>
              <div className="score-num">
                {stats.level}
                <em> · {stats.levelName}</em>
              </div>
              <div className="score-cap">LEVEL</div>
            </div>
          </div>
          <div className="reward-bar" style={{ marginTop: 12 }}>
            <span
              style={{
                width: `${stats.levelSpan > 0 ? Math.min(100, Math.round((stats.intoLevel / stats.levelSpan) * 100)) : 100}%`,
              }}
            />
          </div>
          <div className="score-next">
            {stats.nextName ? `${stats.toNext} points to ${stats.nextName}` : "Top level reached"}
          </div>
          <div className="score-share">
            <ShareButton stats={stats} />
          </div>
        </div>
      )}

      <div className="card">
        <div className="field-label">Training as</div>
        {editingName ? (
          <div className="voice-row">
            <input
              className="goal-input"
              style={{ minHeight: 0, height: 44, padding: "10px 12px" }}
              value={name}
              maxLength={60}
              placeholder="Your name"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
              }}
            />
            <button type="button" className="btn btn-small btn-ghost" onClick={commitName}>
              Save
            </button>
          </div>
        ) : (
          <div className="hist-name">
            <span>{name || "Add your name"}</span>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setEditingName(true)}>
              {name ? "Change" : "Add"}
            </button>
          </div>
        )}
      </div>

      {!loading && rows.length > 0 && (
        <div className="stats">
          <div className="stat">
            <div className="stat-num">{rows.length}</div>
            <div className="stat-label">SESSIONS</div>
          </div>
          <div className="stat">
            <div className="stat-num">{rows.reduce((n, r) => n + r.sets, 0)}</div>
            <div className="stat-label">SETS</div>
          </div>
          <div className="stat">
            <div className="stat-num">{total}</div>
            <div className="stat-label">REPS</div>
          </div>
        </div>
      )}

      {loading && <div className="card muted">Loading…</div>}

      {!loading && rows.length === 0 && (
        <div className="card">
          <div className="summary-row">
            <span>No sessions yet</span>
            <span className="muted">Finish one and it lands here</span>
          </div>
        </div>
      )}

      {rows.map((row, i) => (
        <Reveal key={`r-${row.id || "local"}-${i}`} delay={Math.min(240, i * 60)}>
        <div
          key={`${row.id || "local"}-${i}`}
          className="card"
          style={{ cursor: row.remote ? "pointer" : "default" }}
          onClick={() => void toggle(row.id)}
        >
          <div className="summary-row">
            <span>
              <strong>{row.focus}</strong>
            </span>
            <span className="muted">{prettyDate(row.when)}</span>
          </div>
          <div className="hist-meta">
            <span>
              {row.sets} {row.sets === 1 ? "set" : "sets"}
            </span>
            <span className="sep">·</span>
            <span>{row.reps} reps</span>
            {row.minutes !== null && (
              <>
                <span className="sep">·</span>
                <span>{row.minutes} min</span>
              </>
            )}
            {row.remote && <span className="sep">·</span>}
            {row.remote && <span>{prettyTime(row.when)}</span>}
          </div>
          <div className="hist-ex">
            {row.exercises
              .slice(0, 3)
              .map((e) => e.name)
              .join(" · ")}
            {row.exercises.length > 3 ? ` +${row.exercises.length - 3} more` : ""}
          </div>
          {row.remote && openId !== row.id && (
            <div className="hist-hint">Tap to see every set</div>
          )}
          {openId === row.id && row.remote && (
            <div className="hist-sets">
              {detail && detail.id === row.id ? (
                detail.lines.length > 0 ? (
                  detail.lines.map((line, n) => (
                    <div className="hist-set" key={n}>
                      {line.name} · set {line.set} · <span>{line.reps} reps</span>
                    </div>
                  ))
                ) : (
                  <div className="hist-set">No sets were logged in this one.</div>
                )
              ) : (
                <div className="hist-set">Loading the sets…</div>
              )}
            </div>
          )}
        </div>
        </Reveal>
      ))}

      <div className="spacer" style={{ minHeight: 18 }} />

      <button type="button" className="btn btn-primary" onClick={onBack}>
        Back to the coach
      </button>

      <p className="footer-note">
        {remote ? "Stored in Postgres on the server." : "Stored in this browser."} Udan is a training
        assistant, not medical advice.
      </p>
    </div>
  );
}
