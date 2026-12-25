"use client";

import { getExercise } from "@/lib/exercises";
import { GROUP_EN } from "@/lib/lines";
import type { SessionPlan } from "@/lib/types";

export default function PlanScreen({
  plan,
  onStart,
  onAgain,
  building,
}: {
  plan: SessionPlan;
  onStart: () => void;
  onAgain: () => void;
  building: boolean;
}) {
  return (
    <div>
      <h1 className="screen-title">{plan.title_en}</h1>
      <p className="screen-sub">{plan.focus_en}</p>

      <div className="plan-list">
        {plan.blocks.map((b, i) => {
          const ex = getExercise(b.exerciseId);
          const meta = [ex ? GROUP_EN[ex.group] : "", b.load_en].filter(Boolean).join(" · ");
          return (
            <div className="plan-row" key={`${b.exerciseId}-${i}`}>
              <div className="plan-index">{i + 1}</div>
              <div className="plan-main">
                <div className="plan-name">{ex?.name_en || b.exerciseId}</div>
                <div className="plan-meta">{meta}</div>
              </div>
              <div className="plan-dose">
                {b.sets} × {b.reps}
                <small>rest {b.restSec}s</small>
              </div>
            </div>
          );
        })}
      </div>

      <button type="button" className="btn btn-primary" onClick={onStart} disabled={building}>
        Start session
      </button>

      <div style={{ display: "flex", gap: 8, marginTop: 9 }}>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          style={{ flex: 1 }}
          onClick={onAgain}
          disabled={building}
        >
          {building ? "Rebuilding…" : "New plan"}
        </button>
      </div>

      <p className="footer-note">
        The mic opens when you start. After each set, say your reps and it logs them.
      </p>
    </div>
  );
}
