"use client";

import { useMemo, useState } from "react";
import BodyMap from "./BodyMap";
import VoiceInput from "./VoiceInput";
import EquipmentIcon from "./EquipmentIcon";
import { MUSCLES, focusTitle, type Muscle } from "@/lib/muscles";
import { getExercise, nameEn } from "@/lib/exercises";
import type { GameStats } from "@/lib/gamify";
import type { HistoryEntry } from "@/lib/types";

const QUICK_GOALS = [
  "Leg day, 40 min",
  "Chest & shoulders",
  "Back & arms",
  "At home, no equipment",
  "Full body, 25 min",
];

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * The first tab: what she is training, picked on a body, then handed to the
 * voice coach to build. The body map is the new part; everything under it is the
 * goal input the coach already used.
 */
export default function WorkoutsTab({
  name,
  goal,
  setGoal,
  focus,
  setFocus,
  onBuild,
  building,
  stats,
  history,
  onOpenHistory,
  onOpenPlan,
  error,
  onError,
  keyConfigured,
}: {
  name: string;
  goal: string;
  setGoal: (v: string) => void;
  focus: Muscle[];
  setFocus: (m: Muscle[]) => void;
  onBuild: () => void;
  building: boolean;
  stats: GameStats;
  history: HistoryEntry[];
  onOpenHistory: () => void;
  onOpenPlan: () => void;
  error: string | null;
  onError: (m: string) => void;
  keyConfigured: boolean;
}) {
  const selected = useMemo(() => new Set(focus), [focus]);
  const [showAll, setShowAll] = useState(false);
  const last = history[history.length - 1];

  function toggle(m: Muscle) {
    const next = new Set(selected);
    if (next.has(m)) next.delete(m);
    else next.add(m);
    setFocus([...next]);
  }

  const shown = showAll ? QUICK_GOALS : QUICK_GOALS.slice(0, 3);

  return (
    <div>
      <div className="greet">
        <h1 className="greet-title">
          {greeting()}
          {name ? `, ${name}` : ""}
        </h1>
        <p className="greet-sub">
          {focus.length ? `${focusTitle(focus)} today` : "Pick what you are training, or just say it"}
        </p>
      </div>

      {!keyConfigured && (
        <div className="banner">
          <div>
            <strong>Sarvam key missing.</strong> Add <code>SARVAM_API_KEY</code> to <code>.env.local</code>{" "}
            or to your Vercel environment variables. The plan still builds; the voice needs it.
          </div>
        </div>
      )}

      {error && <div className="banner error">{error}</div>}

      <div className="section-head">
        <span className="section-title">Muscle focus</span>
        {focus.length > 0 && (
          <button type="button" className="section-link" onClick={() => setFocus([])}>
            Clear
          </button>
        )}
      </div>

      <BodyMap selected={selected} onToggle={toggle} />

      {focus.length > 0 && (
        <div className="muscle-tags">
          {focus.map((m) => (
            <span className="muscle-tag" key={m}>
              {MUSCLES.find((x) => x.id === m)?.label}
              <button type="button" onClick={() => toggle(m)} aria-label={`Remove ${m}`}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="section-head">
        <span className="section-title">Today&apos;s goal</span>
      </div>

      <div className="card">
        {/* The mic belongs with the box it fills, not up the page from it. */}
        <div className="goal-voice">
          <VoiceInput onText={(t) => setGoal(t)} onError={onError} disabled={building} title="Say your workout" />
          <span className="goal-voice-main">
            <span className="goal-voice-title">Say your workout</span>
            <span className="goal-voice-sub">
              {goal ? `"${goal}"` : "Tap the mic and talk. It fills this box in."}
            </span>
          </span>
        </div>
        <textarea
          className="textarea"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="e.g. Leg day, 40 minutes, dumbbells only"
          aria-label="Today's goal"
        />
        <div className="chips" style={{ marginTop: 12 }}>
          {shown.map((q) => (
            <button key={q} type="button" className="chip" onClick={() => setGoal(q)}>
              {q}
            </button>
          ))}
          {!showAll && (
            <button type="button" className="chip" onClick={() => setShowAll(true)}>
              More
            </button>
          )}
        </div>
      </div>

      <button type="button" className="btn btn-primary" onClick={onBuild} disabled={building}>
        {building ? <span className="spinner" aria-hidden="true" /> : null}
        {building ? "Building…" : "Build session"}
      </button>

      {stats.sessions > 0 && (
        <>
          <div className="section-head">
            <span className="section-title">This week</span>
            <button type="button" className="section-link" onClick={onOpenHistory}>
              History
            </button>
          </div>
          <div className="stats">
            <div className="stat">
              <div className="stat-num">{stats.sessions}</div>
              <div className="stat-label">Sessions</div>
            </div>
            <div className="stat">
              <div className="stat-num">{stats.streak}</div>
              <div className="stat-label">Day streak</div>
            </div>
            <div className="stat">
              <div className="stat-num">{stats.points}</div>
              <div className="stat-label">Points</div>
            </div>
          </div>
        </>
      )}

      <div className="section-head">
        <span className="section-title">This week&apos;s plan</span>
        <button type="button" className="section-link" onClick={onOpenPlan}>
          Open
        </button>
      </div>

      {last ? (
        <div className="card">
          <div className="row" style={{ paddingTop: 0 }}>
            <span>Last session</span>
            <span className="row-value">{last.title_en}</span>
          </div>
          <div className="row" style={{ paddingBottom: 0, borderBottom: 0 }}>
            <span>Logged</span>
            <span className="row-value">
              {last.totalSets} sets · {last.totalReps} reps
            </span>
          </div>
        </div>
      ) : (
        <div className="empty">Nothing logged yet. Build a session and the numbers start here.</div>
      )}

      <p className="footer-note">
        Udan is a training assistant, not medical advice. If something hurts, stop.
      </p>
    </div>
  );
}
