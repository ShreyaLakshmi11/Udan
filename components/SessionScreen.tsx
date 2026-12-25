"use client";

import { useState } from "react";
import MicButton, { type MicState } from "./MicButton";
import { getExercise } from "@/lib/exercises";
import { GROUP_EN, type Line } from "@/lib/lines";
import type { SessionState } from "@/lib/types";

export default function SessionScreen({
  state,
  coach,
  heard,
  mic,
  level,
  restLeft,
  restTotal,
  auto,
  error,
  onMic,
  onRepeat,
  onSkip,
  onFinish,
  onSay,
  onToggleAuto,
}: {
  state: SessionState;
  coach: Line | null;
  heard: string;
  mic: MicState;
  level: number;
  restLeft: number;
  restTotal: number;
  auto: boolean;
  error: string | null;
  onMic: () => void;
  onRepeat: () => void;
  onSkip: () => void;
  onFinish: () => void;
  onSay: (text: string) => void;
  onToggleAuto: () => void;
}) {
  const [typed, setTyped] = useState("");
  const block = state.plan.blocks[state.block];
  const ex = block ? getExercise(block.exerciseId) : undefined;

  const totalSets = state.plan.blocks.reduce((n, b) => n + b.sets, 0);
  const doneSets = state.log.length;
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;
  const resting = restLeft > 0;
  const restPct = resting && restTotal > 0 ? Math.round(((restTotal - restLeft) / restTotal) * 100) : 0;

  const label =
    mic === "listening"
      ? "Listening… speak"
      : mic === "preparing"
        ? "Preparing audio…"
        : mic === "thinking"
        ? "Thinking…"
        : mic === "speaking"
          ? "Udan is speaking…"
          : resting
            ? `Rest ${restLeft}s`
            : auto
              ? "Tap the mic and talk"
              : "Hands-free off";

  function send() {
    const text = typed.trim();
    if (!text) return;
    setTyped("");
    onSay(text);
  }

  if (!block || !ex) {
    return (
      <div>
        <h1 className="screen-title">Session done</h1>
        <button type="button" className="btn btn-primary" onClick={onFinish}>
          Finish
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <div className="session-top">
        <div className="progress-wrap">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="counter">
          {state.block + 1}/{state.plan.blocks.length} · {doneSets}/{totalSets} sets
        </div>
      </div>

      {error && <div className="banner error">{error}</div>}

      <div className="exercise-card">
        <div className="exercise-kicker">{resting ? `REST · ${restLeft}s` : "NOW"}</div>
        <h1 className="exercise-name">{ex.name_en}</h1>
        <div className="exercise-en">
          {GROUP_EN[ex.group]}
          {block.load_en ? ` · ${block.load_en}` : ""}
        </div>

        <div className="dose-row">
          <div className="dose">
            <div className="dose-num">
              {state.set}
              <em>/{block.sets}</em>
            </div>
            <div className="dose-label">SET</div>
          </div>
          <div className="dose">
            <div className="dose-num">{block.reps}</div>
            <div className="dose-label">REPS</div>
          </div>
          <div className="set-dots" aria-hidden="true">
            {Array.from({ length: block.sets }).map((_, i) => (
              <span
                key={i}
                className={`set-dot${i + 1 < state.set ? " done" : i + 1 === state.set ? " now" : ""}`}
              />
            ))}
          </div>
        </div>

        <p className="cue">{ex.cue_en}</p>
      </div>

      <div className="talk">
        {heard && <div className="bubble said">{heard}</div>}
        {coach && <div className="bubble coach">{coach.en}</div>}
      </div>

      <div className="dock">
        <MicButton state={mic} level={level} restPct={restPct} onClick={onMic} />
        <div className="mic-label">
          {mic === "idle" && !resting ? <strong>{label}</strong> : label}
        </div>

        <div className="actions">
          <button type="button" className="btn btn-ghost btn-small" onClick={onRepeat}>
            Repeat
          </button>
          <button type="button" className="btn btn-ghost btn-small" onClick={onSkip}>
            Skip
          </button>
          <button type="button" className="btn btn-ghost btn-small" onClick={onFinish}>
            Finish
          </button>
        </div>

        <div className="textrow">
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") send();
            }}
            placeholder="Type: 10 reps, done"
            aria-label="Type instead of speaking"
          />
          <button type="button" onClick={send} aria-label="Send">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M4 12h13M12 5l7 7-7 7"
                stroke="#cfd8e3"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        <button type="button" className="toggle" onClick={onToggleAuto}>
          <span className={`switch${auto ? " on" : ""}`} aria-hidden="true" />
          Hands-free {auto ? "on" : "off"}
        </button>
      </div>
    </div>
  );
}
