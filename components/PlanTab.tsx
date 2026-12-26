"use client";

import Thumb from "./Thumb";
import { buildWeek } from "@/lib/week";
import type { Difficulty } from "@/lib/difficulty";
import type { Muscle } from "@/lib/muscles";
import type { WeekDay } from "@/lib/week";

/**
 * The week, day by day. Today is marked, rest days are quiet, and each day shows
 * its exercises as thumbnails with the dose underneath.
 */
export default function PlanTab({
  difficulty,
  focus,
  onStartDay,
}: {
  difficulty: Difficulty;
  focus: Muscle[];
  onStartDay: (day: WeekDay) => void;
}) {
  const today = (new Date().getDay() + 6) % 7; // Monday = 0
  const week = buildWeek(difficulty, today, focus);

  return (
    <div>
      <h1 className="screen-title">This week</h1>
      <p className="screen-sub">
        {difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} · sets and rest follow your level.
      </p>

      <div className="section-head">
        <span className="section-title">Seven days</span>
      </div>

      <div className="week">
        {week.map((day) => (
          <div key={day.index} className={`day${day.rest ? " rest" : ""}${day.label === "Today" ? " today" : ""}`}>
            <div>
              <div className="day-name">{day.label}</div>
              <div className="day-date">{new Date(Date.now() + (day.index - today) * 864e5).getDate()}</div>
            </div>
            <div className="day-main">
              <div className="day-title">{day.focus}</div>
              <div className="day-focus">
                {day.rest ? "Rest day. Walk, stretch, eat." : `${day.blocks.length} exercises`}
              </div>
              {!day.rest && (
                <div className="day-thumbs">
                  {day.blocks.map((b) => (
                    <div className="day-ex" key={b.id}>
                      <Thumb exerciseId={b.id} size="sm" />
                      <span className="day-dose">
                        {b.sets} × {b.reps}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {!day.rest && day.label === "Today" && (
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  style={{ marginTop: 10 }}
                  onClick={() => onStartDay(day)}
                >
                  Start today
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="footer-note">
        The plan follows the level in Profile. Change it there and the week reshapes.
      </p>
    </div>
  );
}
