"use client";

import { getExercise, nameEn } from "@/lib/exercises";
import type { SessionState } from "@/lib/types";

export default function DoneScreen({
  state,
  onNew,
  onHistory,
}: {
  state: SessionState;
  onNew: () => void;
  onHistory: () => void;
}) {
  const totalSets = state.log.length;
  const totalReps = state.log.reduce((n, l) => n + l.reps, 0);
  const started = new Date(state.startedAt).getTime();
  const minutes = Math.max(1, Math.round((Date.now() - started) / 60000));

  const best = new Map<number, number>();
  for (const l of state.log) best.set(l.block, Math.max(best.get(l.block) || 0, l.reps));

  return (
    <div>
      <h1 className="screen-title">Session done</h1>
      <p className="screen-sub">
        Good work. Saved to your history. Next session starts a little harder than this one.
      </p>

      <div className="stats">
        <div className="stat">
          <div className="stat-num">{totalSets}</div>
          <div className="stat-label">SETS</div>
        </div>
        <div className="stat">
          <div className="stat-num">{totalReps}</div>
          <div className="stat-label">REPS</div>
        </div>
        <div className="stat">
          <div className="stat-num">{minutes}</div>
          <div className="stat-label">MINUTES</div>
        </div>
      </div>

      <div className="card">
        {state.plan.blocks.map((b, i) => {
          const ex = getExercise(b.exerciseId);
          const reps = best.get(i) || 0;
          return (
            <div className="summary-row" key={`${b.exerciseId}-${i}`}>
              <span>{ex ? nameEn(ex) : b.exerciseId}</span>
              <span className={reps > 0 ? "" : "muted"}>{reps > 0 ? `${reps} reps` : "—"}</span>
            </div>
          );
        })}
      </div>

      <div className="spacer" style={{ minHeight: 18 }} />

      <button type="button" className="btn btn-primary" onClick={onNew}>
        New session
      </button>

      <button type="button" className="btn btn-ghost" style={{ marginTop: 10, width: "100%" }} onClick={onHistory}>
        See your history
      </button>

      <p className="footer-note">
        This is a training assistant, not medical advice. If pain keeps coming back, see a doctor.
      </p>
    </div>
  );
}
