"use client";

import { useState } from "react";
import { getExercise, nameEn } from "@/lib/exercises";
import type { SessionState } from "@/lib/types";
import type { GameStats } from "@/lib/gamify";
import ShareButton from "./ShareButton";
import { levelFor } from "@/lib/gamify";
import { difficultyOption } from "@/lib/difficulty";

export default function DoneScreen({
  state,
  earned,
  stats,
  name,
  onNew,
  onHistory,
}: {
  state: SessionState;
  earned: number;
  stats: GameStats;
  name: string;
  onNew: () => void;
  onHistory: () => void;
}) {
  const totalSets = state.log.length;
  const totalReps = state.log.reduce((n, l) => n + l.reps, 0);
  const started = new Date(state.startedAt).getTime();
  const minutes = Math.max(1, Math.round((Date.now() - started) / 60000));

  const [skip, setSkip] = useState(false);
  const before = levelFor(Math.max(0, stats.points - earned));
  const leveledUp = before.level < stats.level;
  const [levelBeat, setLevelBeat] = useState(leveledUp);
  const best = new Map<number, number>();
  for (const l of state.log) best.set(l.block, Math.max(best.get(l.block) || 0, l.reps));

  const nothingLogged = totalSets === 0;

  return (
    <div>
      {levelBeat && (
        <div className="levelup" onClick={() => setLevelBeat(false)} role="button" tabIndex={0}>
          <div className="levelup-kicker">LEVEL UP</div>
          <div className="levelup-num">{stats.level}</div>
          <div className="levelup-name">{stats.levelName}</div>
          <div className="levelup-hint">Tap to continue</div>
        </div>
      )}
      <h1 className="screen-title">Session done</h1>
      <p className="screen-sub">
        {name ? `${name}, that` : "That"} is in your history. Next session starts a little harder than this
        one.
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

      {nothingLogged ? (
        <div className="reward quiet">
          <div className="reward-total">
            No sets were logged this time, so nothing was scored and nothing was added to your
            streak. The session is still saved.
          </div>
        </div>
      ) : (
      <div
        className="reward"
        onClick={() => setSkip(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setSkip(true);
        }}
        aria-label="Skip the reward animation"
      >
        <div className="reward-top">
          <div className="reward-points">
            <span className="reward-plus">+</span>
            {earned}
            <span className="reward-unit">points</span>
          </div>
          <div className={`reward-streak${stats.streak > 1 ? " hot" : ""}`}>
            {stats.streak > 1 ? `${stats.streak} days in a row` : "Streak starts today"}
          </div>
        </div>

        <div className="reward-level">
          <div className="reward-level-row">
            <span>
              Level {stats.level} · {stats.levelName}
            </span>
            <span className="muted">
              {stats.nextName ? `${stats.toNext} to ${stats.nextName}` : "Top level"}
            </span>
          </div>
          <div className="reward-bar">
            <span
              style={{
                width: `${stats.levelSpan > 0 ? Math.min(100, Math.round((stats.intoLevel / stats.levelSpan) * 100)) : 100}%`,
              }}
            />
          </div>
        </div>

        <div className="reward-share">
          <ShareButton stats={stats} label="Share this streak on X" />
        </div>

        <div className="reward-total">
          {name ? `${name}, ` : ""}
          {stats.points} points in total · {stats.sessions} {stats.sessions === 1 ? "session" : "sessions"} logged
          {state.difficulty ? ` · ${difficultyOption(state.difficulty).label.toLowerCase()}` : ""}
        </div>
      </div>

      )}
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
