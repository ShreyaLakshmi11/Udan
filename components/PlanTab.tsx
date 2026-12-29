"use client";

import { useState } from "react";

import { getExercise, nameEn } from "@/lib/exercises";
import VoiceRow from "./VoiceRow";
import { buildWeek } from "@/lib/week";
import type { Difficulty } from "@/lib/difficulty";
import type { Muscle } from "@/lib/muscles";
import type { WeekDay } from "@/lib/week";
import { planGreeting } from "@/lib/tabVoice";
import type { Rebalance } from "@/lib/missed";

/**
 * The week, day by day. Today is marked, rest days are quiet, and each day shows
 * its exercises as thumbnails with the dose underneath.
 */
export default function PlanTab({
  difficulty,
  focus,
  rebalance,
  onStartDay,
  name,
  onVoice,
  onVoiceError,
}: {
  difficulty: Difficulty;
  focus: Muscle[];
  /** Today, rebuilt around a missed day. Null before the week has any history. */
  rebalance: Rebalance;
  onStartDay: (day: WeekDay) => void;
  name: string;
  onVoice: (text: string) => Promise<string | null> | string | null;
  onVoiceError: (message: string) => void;
}) {
  const today = (new Date().getDay() + 6) % 7; // Monday = 0
  const [open, setOpen] = useState<number | null>(null);
  const week = buildWeek(difficulty, today, focus);

  return (
    <div>
      <h1 className="screen-title">This week</h1>
      <p className="screen-sub">
        {difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} · sets and rest follow your level.
      </p>

      {rebalance.note && (
        <div className="banner" role="status">
          <strong>Rebalanced.</strong> {rebalance.note}
        </div>
      )}

      <div className="section-head">
        <span className="section-title">Seven days</span>
      </div>

      <div className="week">
        {week.map((planned) => {
          // Today is drawn from the rebalanced day, so the extra block is on
          // the row she taps, not only in the note above it.
          const day = planned.index === today ? { ...rebalance.day, label: planned.label } : planned;
          return (
          <div key={day.index} className={`day${day.rest ? " rest" : ""}${day.label === "Today" ? " today" : ""}`}>
            <div>
              <div className="day-name">{day.label}</div>
              <div className="day-date">{new Date(Date.now() + (day.index - today) * 864e5).getDate()}</div>
            </div>
            <div className="day-main">
              <div className="day-title">{day.focus}</div>
              <div className="day-focus">
                {day.rest
                  ? "Rest day. Walk, stretch, eat."
                  : `${day.blocks.length} exercises${day.index === today && rebalance.covered ? `, including ${rebalance.covered.focus} you missed` : ""}`}
              </div>
              {!day.rest && (
                <div className="day-names">
                  {(open === day.index ? day.blocks : day.blocks.slice(0, 3)).map((b) => {
                    const ex = getExercise(b.id);
                    return (
                      <span className="day-name-item" key={b.id}>
                        <span>{ex ? nameEn(ex) : b.id}</span>
                        <em>
                          {b.sets} × {b.reps}
                          {b.unit === "sec" ? "s" : ""}
                        </em>
                      </span>
                    );
                  })}
                  {day.blocks.length > 3 && (
                    <button
                      type="button"
                      className="day-more"
                      onClick={() => setOpen(open === day.index ? null : day.index)}
                    >
                      {open === day.index ? "Show less" : `+${day.blocks.length - 3} more`}
                    </button>
                  )}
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
          );
        })}
      </div>

      <VoiceRow
        name={name}
        greeting={planGreeting(name)}
        title="Ask about your week"
        sub="What is Wednesday. Make it a pull week."
        onVoice={onVoice}
        onError={onVoiceError}
      />

      <p className="footer-note">
        The plan follows the level in Profile. Change it there and the week reshapes.
      </p>
    </div>
  );
}
