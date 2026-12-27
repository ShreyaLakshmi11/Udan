"use client";

import { useEffect, useState } from "react";
import { getExercise, nameEn } from "@/lib/exercises";
import VoiceRow from "./VoiceRow";
import Leaderboard from "./Leaderboard";
import { progressGreeting } from "@/lib/tabVoice";
import { loadHistory, loadMeasures, saveMeasure, type Measure } from "@/lib/storage";
import { statsFrom } from "@/lib/gamify";
import type { HistoryEntry } from "@/lib/types";

/** 20 Dec: the day a measurement was logged, short. */
function shortDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function valueText(v: number, unit: string): string {
  if (!unit) return `${v}`;
  if (unit === "%") return `${v}%`;
  return `${v} ${unit}`;
}

/**
 * One measurement over time: nothing logged says what to do, one entry shows
 * the number and its date, two or more add the change since the last one and
 * the line itself. No placeholder dashes and no notes about how charts work.
 */
function Chart({
  points,
  dates,
  label,
  unit = "",
  emptyHint,
  showDelta = true,
  fromZero = false,
}: {
  points: number[];
  dates: string[];
  label: string;
  unit?: string;
  emptyHint: string;
  showDelta?: boolean;
  fromZero?: boolean;
}) {
  const w = 320;
  const h = 120;
  const pad = 8;
  const latest = points.length ? points[points.length - 1] : null;
  const latestDate = dates.length ? dates[dates.length - 1] : "";
  const previous = points.length > 1 ? points[points.length - 2] : null;
  const previousDate = dates.length > 1 ? dates[dates.length - 2] : "";

  if (points.length === 0 || latest === null) {
    return (
      <div className="card">
        <span className="field-label">{label}</span>
        <p className="body-note">{emptyHint}</p>
      </div>
    );
  }

  if (points.length === 1) {
    return (
      <div className="card">
        <div className="row" style={{ padding: 0, borderBottom: 0 }}>
          <span className="field-label" style={{ margin: 0 }}>
            {label}
          </span>
          <span className="row-value">{valueText(latest, unit)}</span>
        </div>
        <p className="body-note">Logged {shortDate(latestDate)}.</p>
      </div>
    );
  }

  // A body measurement moves a little; a rep count starts at zero. The line
  // should show the change it has, not flatten it against a baseline it does
  // not have.
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const base = fromZero ? Math.min(lo, 0) : lo;
  const top = fromZero ? Math.max(hi, 1) : hi;
  const slack = fromZero ? 0 : Math.max((top - base) * 0.3, 0.5);
  const min = base - slack;
  const max = top + slack;
  const span = Math.max(0.001, max - min);
  const step = points.length > 1 ? (w - pad * 2) / (points.length - 1) : 0;
  const coords = points.map((v, i) => [pad + i * step, h - pad - ((v - min) / span) * (h - pad * 2)]);
  const path = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const delta = previous === null ? 0 : latest - previous;
  const change =
    delta === 0
      ? `No change since ${shortDate(previousDate)}`
      : `${valueText(Math.abs(Number(delta.toFixed(1))), unit)} ${delta > 0 ? "up" : "down"} since ${shortDate(previousDate)}`;

  return (
    <div className="card" style={{ paddingBottom: 10 }}>
      <div className="row" style={{ padding: 0, borderBottom: 0 }}>
        <span className="field-label" style={{ margin: 0 }}>
          {label}
        </span>
        <span className="row-value">{valueText(latest, unit)}</span>
      </div>
      {showDelta && <p className="body-note">{change}</p>}
      <svg className="chart" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={label}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} className="chart-grid" x1={0} x2={w} y1={h * f} y2={h * f} />
        ))}
        <path className="chart-line" d={path} />
        {coords.map(([x, y], i) => (
          <circle key={i} className="chart-dot" cx={x} cy={y} r={2.5} />
        ))}
      </svg>
    </div>
  );
}

export default function ProgressTab({
  history,
  name,
  onVoice,
  onVoiceError,
}: {
  history: HistoryEntry[];
  name: string;
  onVoice: (text: string) => Promise<string | null> | string | null;
  onVoiceError: (message: string) => void;
}) {
  const [measures, setMeasures] = useState<Measure[]>([]);
  const [weight, setWeight] = useState("");
  const [fat, setFat] = useState("");

  useEffect(() => setMeasures(loadMeasures()), []);

  const stats = statsFrom(
    history.map((h) => ({ date: h.date, sets: h.totalSets, reps: h.totalReps, difficulty: h.difficulty })),
  );

  // Per-exercise best from the device history, newest first.
  const best = new Map<string, number>();
  for (const h of loadHistory()) {
    for (const e of h.exercises) best.set(e.id, Math.max(best.get(e.id) ?? 0, e.reps));
  }
  const prs = [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

  const recent = history.slice(-8);
  const volume = recent.map((h) => h.totalReps);
  const volumeDates = recent.map((h) => h.date);
  const weighed = measures.filter((m) => m.weightKg !== null);
  const weighedFat = measures.filter((m) => m.bodyFat !== null);
  const weights = weighed.map((m) => m.weightKg as number);
  const weightDates = weighed.map((m) => m.date);
  const fats = weighedFat.map((m) => m.bodyFat as number);
  const fatDates = weighedFat.map((m) => m.date);
  /** Only the days she actually logged something, newest first, no dashes. */
  const logged = measures
    .map((m) => ({
      date: m.date,
      parts: [m.weightKg !== null ? `${m.weightKg} kg` : null, m.bodyFat !== null ? `${m.bodyFat}%` : null].filter(
        (part): part is string => part !== null,
      ),
    }))
    .filter((m) => m.parts.length > 0)
    .reverse();

  function addMeasure() {
    const w = Number(weight);
    const f = Number(fat);
    if (!Number.isFinite(w) && !Number.isFinite(f)) return;
    const entry: Measure = {
      date: new Date().toISOString().slice(0, 10),
      weightKg: Number.isFinite(w) && weight ? w : null,
      bodyFat: Number.isFinite(f) && fat ? f : null,
    };
    setMeasures(saveMeasure(entry));
    setWeight("");
    setFat("");
  }

  return (
    <div>
      <h1 className="screen-title">Progress</h1>

      <Leaderboard />

      <div className="section-head">
        <span className="section-title">All time</span>
      </div>
      <div className="stats">
        <div className="stat">
          <div className="stat-num">{stats.sessions}</div>
          <div className="stat-label">Sessions</div>
        </div>
        <div className="stat">
          <div className="stat-num">{stats.sets}</div>
          <div className="stat-label">Sets</div>
        </div>
        <div className="stat">
          <div className="stat-num">{stats.reps}</div>
          <div className="stat-label">Reps</div>
        </div>
      </div>

      <div className="section-head">
        <span className="section-title">Volume</span>
        {volume.length > 0 && <span className="section-link">last {volume.length} sessions</span>}
      </div>
      <Chart
        points={volume}
        dates={volumeDates}
        label="Reps per session"
        emptyHint="Nothing logged yet. Finish a session and the volume shows up here."
        showDelta={false}
        fromZero
      />

      <div className="section-head">
        <span className="section-title">Personal bests</span>
      </div>
      <div className="card">
        {prs.length === 0 && (
          <div className="empty" style={{ padding: 14 }}>
            No sets logged yet. Finish a session and the best lift per exercise lands here.
          </div>
        )}
        {prs.map(([id, reps]) => {
          const ex = getExercise(id);
          return (
            <div className="row" key={id}>
              <span>{ex ? nameEn(ex) : id}</span>
              <span className="row-value">
                {reps} reps <span className="pr-badge" style={{ marginLeft: 6 }}>PR</span>
              </span>
            </div>
          );
        })}
      </div>

      <div className="section-head">
        <span className="section-title">Body</span>
      </div>

      <Chart
        points={weights}
        dates={weightDates}
        label="Weight (kg)"
        unit="kg"
        emptyHint="Nothing logged yet. Add your weight below."
      />
      <Chart
        points={fats}
        dates={fatDates}
        label="Body fat (%)"
        unit="%"
        emptyHint="Nothing logged yet. Add your body fat below."
      />

      {logged.length > 0 && (
        <div className="card">
          {logged.slice(0, 6).map((m) => (
            <div className="row" key={m.date}>
              <span>{shortDate(m.date)}</span>
              <span className="row-value">{m.parts.join(" · ")}</span>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <span className="field-label">Log today</span>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            className="input"
            inputMode="decimal"
            placeholder="Weight kg"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            aria-label="Weight in kilograms"
          />
          <input
            className="input"
            inputMode="decimal"
            placeholder="Body fat %"
            value={fat}
            onChange={(e) => setFat(e.target.value)}
            aria-label="Body fat percentage"
          />
        </div>
        <button type="button" className="btn btn-secondary" style={{ marginTop: 10 }} onClick={addMeasure}>
          Save measurement
        </button>
      </div>

      <VoiceRow
        name={name}
        greeting={progressGreeting(name)}
        title="Ask about your numbers"
        sub="How many sessions this week. What is my streak."
        onVoice={onVoice}
        onError={onVoiceError}
      />
    </div>
  );
}
