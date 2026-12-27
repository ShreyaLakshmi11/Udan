"use client";

import { useEffect, useState } from "react";
import { getExercise, nameEn } from "@/lib/exercises";
import VoiceRow from "./VoiceRow";
import { progressGreeting } from "@/lib/tabVoice";
import { loadHistory, loadMeasures, saveMeasure, type Measure } from "@/lib/storage";
import { statsFrom } from "@/lib/gamify";
import type { HistoryEntry } from "@/lib/types";

/** A small line chart: grey grid, one blue line, no animation. */
function Chart({ points, label, unit = "" }: { points: number[]; label: string; unit?: string }) {
  const w = 320;
  const h = 120;
  const pad = 8;
  const max = Math.max(1, ...points);
  const min = Math.min(...points, 0);
  const span = Math.max(1, max - min);
  const step = points.length > 1 ? (w - pad * 2) / (points.length - 1) : 0;
  const coords = points.map((v, i) => [pad + i * step, h - pad - ((v - min) / span) * (h - pad * 2)]);
  const path = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

  if (points.length < 2) {
    return (
      <div className="card">
        <div className="row" style={{ padding: 0, borderBottom: 0 }}>
          <span className="field-label" style={{ margin: 0 }}>
            {label}
          </span>
          <span className="row-value">—</span>
        </div>
        <p className="hint" style={{ marginTop: 6 }}>
          Two entries and this becomes a line.
        </p>
      </div>
    );
  }

  return (
    <div className="card" style={{ paddingBottom: 10 }}>
      <div className="row" style={{ padding: 0, borderBottom: 0 }}>
        <span className="field-label" style={{ margin: 0 }}>
          {label}
        </span>
        <span className="row-value">{points.length ? `${points[points.length - 1]}` : "—"}</span>
      </div>
      <svg className="chart" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={label}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} className="chart-grid" x1={0} x2={w} y1={h * f} y2={h * f} />
        ))}
        {points.length > 1 && <path className="chart-line" d={path} />}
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

  const volume = history.slice(-8).map((h) => h.totalReps);
  const weights = measures.filter((m) => m.weightKg !== null).map((m) => m.weightKg as number);
  const fats = measures.filter((m) => m.bodyFat !== null).map((m) => m.bodyFat as number);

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
      <p className="screen-sub">Everything here comes from sessions logged on this device.</p>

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
      <Chart points={volume} label="Reps per session" />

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

      <Chart points={weights} label="Weight (kg)" />
      <Chart points={fats} label="Body fat (%)" />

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

      {measures.length > 0 && (
        <div className="card">
          {measures
            .slice()
            .reverse()
            .slice(0, 6)
            .map((m) => (
              <div className="row" key={m.date}>
                <span>{m.date}</span>
                <span className="row-value">
                  {m.weightKg !== null ? `${m.weightKg} kg` : "—"}
                  {m.bodyFat !== null ? ` · ${m.bodyFat}%` : ""}
                </span>
              </div>
            ))}
        </div>
      )}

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
