"use client";

import { useState, type ReactNode } from "react";
import Ring from "./Ring";
import EquipmentIcon from "./EquipmentIcon";
import MicButton, { type MicState } from "./MicButton";
import LevelMeter from "./LevelMeter";
import { GROUP_EN, getExercise, nameEn } from "@/lib/exercises";
import { langOption, type Lang } from "@/lib/lang";
import type { MeterInfo } from "@/lib/listener";
import type { Line } from "@/lib/lines";
import type { SessionState } from "@/lib/types";

function mmss(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.max(0, sec) % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function SessionScreen({
  state,
  coach,
  heard,
  heardLang,
  replyLang,
  mic,
  meter,
  restLeft,
  restTotal,
  timerLeft,
  timerTotal,
  timerRunning,
  auto,
  error,
  name,
  mode,
  onMic,
  onRepeat,
  onSkip,
  onFinish,
  onSay,
  onToggleAuto,
  onTimerToggle,
  camera,
  micPaused,
}: {
  state: SessionState;
  coach: Line | null;
  heard: string;
  /** The language Sarvam heard, and the one the reply was written in. */
  heardLang: Lang | null;
  replyLang: Lang | null;
  mic: MicState;
  meter: MeterInfo;
  restLeft: number;
  restTotal: number;
  timerLeft: number;
  timerTotal: number;
  timerRunning: boolean;
  auto: boolean;
  error: string | null;
  name: string;
  mode: "voice" | "camera";
  onMic: () => void;
  onRepeat: () => void;
  onSkip: () => void;
  onFinish: () => void;
  onSay: (text: string) => void;
  onToggleAuto: () => void;
  onTimerToggle: () => void;
  camera: ReactNode;
  micPaused: boolean;
}) {
  const [typed, setTyped] = useState("");
  const block = state.plan.blocks[state.block];
  const ex = block ? getExercise(block.exerciseId) : undefined;

  const totalSets = state.plan.blocks.reduce((n, b) => n + b.sets, 0);
  const doneSets = state.log.length;
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;
  const resting = restLeft > 0;
  const restPct = resting && restTotal > 0 ? Math.round(((restTotal - restLeft) / restTotal) * 100) : 0;
  const timerPct = timerTotal > 0 ? Math.round(((timerTotal - timerLeft) / timerTotal) * 100) : 0;
  const waitingForReady = !resting && !timerRunning;

  const label =
    micPaused
      ? "Mic paused. Tap to resume"
      : mic === "listening"
        ? "Listening. Just talk."
        : mic === "preparing"
          ? "Preparing audio…"
          : mic === "thinking"
            ? "Thinking…"
            : mic === "speaking"
              ? "Udan is speaking…"
              : resting
                ? `Rest ${restLeft}s`
                : auto
                  ? "Listening. Just talk."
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
    <div className="session">
      <div className="session-top">
        <div className={`progress-wrap${pct >= 100 ? " full" : ""}`}>
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="session-top-row">
          <span className="counter">
            {state.block + 1}/{state.plan.blocks.length} · {doneSets}/{totalSets} sets
          </span>
          <span className={`mode-chip${mode === "camera" ? " camera" : ""}`}>
            {mode === "camera" ? "Camera" : "Voice only"}
          </span>
        </div>
      </div>

      {error && <div className="banner error">{error}</div>}

      <div className="exercise-card" key={`card-${state.block}`}>
        <div className="exercise-head">
          <div className="exercise-head-main">
            <div className="exercise-kicker">{resting ? `REST · ${restLeft}s` : "NOW"}</div>
            <h1 className="exercise-name">{nameEn(ex)}</h1>
            <div className="exercise-en">
              {GROUP_EN[ex.group]}
              {block.load_en ? ` · ${block.load_en}` : ""}
            </div>
          </div>
          <div className="equip" aria-hidden="true">
            <EquipmentIcon equipment={ex.equipment} size={44} />
            <span className="equip-label">{ex.equipment === "none" ? "bodyweight" : ex.equipment}</span>
          </div>
        </div>

        <div className="dose-row">
          <div className="dose">
            <div className="dose-num" key={`set-${state.set}`}>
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

        {state.log.length > 0 && (
          <div className="last-set">
            <span className="last-set-label">Last set</span>
            <span className="last-set-value">
              {state.log[state.log.length - 1].weightKg
                ? `${state.log[state.log.length - 1].weightKg} kg × `
                : ""}
              {state.log[state.log.length - 1].reps} reps
            </span>
          </div>
        )}

        {!resting && timerTotal > 0 && (
          <div className={`timer-row${timerRunning ? " running" : ""}${waitingForReady ? " waiting" : ""}`}>
            <div className="timer-main">
              <Ring
                value={timerTotal > 0 ? timerLeft / timerTotal : 0}
                size={64}
                stroke={4}
                tone={timerRunning ? "accent" : "ok"}
              >
                <span className="timer-num">{mmss(timerLeft)}</span>
              </Ring>
            </div>
            <div className="timer-side">
              <button
                type="button"
                className={`ready-btn${timerRunning ? " on" : ""}`}
                onClick={onTimerToggle}
              >
                {timerRunning ? "Pause timer" : "Say \u201cready\u201d"}
              </button>
              <span className="timer-label">
                {timerRunning ? "SET TIMER RUNNING" : "OR TAP HERE TO START THE SET"}
              </span>
            </div>
          </div>
        )}

        <div className="steps">
          <div className="step">
            <span className="step-k">SETUP</span>
            <span className="step-v">{ex.steps.setup}</span>
          </div>
          <div className="step">
            <span className="step-k">MOVE</span>
            <span className="step-v">{ex.steps.move}</span>
          </div>
          <div className="step">
            <span className="step-k avoid">AVOID</span>
            <span className="step-v">{ex.steps.avoid}</span>
          </div>
        </div>
      </div>

      {mode === "camera" && !resting && camera}

      <div className="talk">
        {heard && (
          <div className="bubble said">
            <span className="bubble-tag">
              {heardLang ? `heard · ${langOption(heardLang).label}` : "heard"}
            </span>
            {heard}
          </div>
        )}
        {coach && (
          <div className="bubble coach">
            <span className="bubble-tag">
              {replyLang ? `replying in ${langOption(replyLang).label}` : "coach"}
            </span>
            {coach.en}
          </div>
        )}
      </div>

      <div className="mic-block">
        <div className="mic-row">
          <MicButton state={mic} level={meter.level} restPct={restPct} onClick={onMic} />
          <div className="mic-side">
            <div className="mic-label">{mic === "idle" && !resting ? <strong>{label}</strong> : label}</div>
            <LevelMeter info={meter} mic={mic} paused={micPaused} />
          </div>
        </div>
      </div>

      <div className="dock">
        <div className="listen-note">
          {micPaused
            ? "The phone paused the mic. One tap brings it back."
            : mic === "speaking"
              ? "Playing the coach"
              : mic === "thinking" || mic === "preparing"
                ? "Working on what you said"
                : resting
                  ? "Rest. It listens again when the set starts"
                  : auto
                    ? "Always listening. No tap needed."
                    : "Tap the mic, then talk"}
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
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        <div className="toggles">
          <button type="button" className="toggle" onClick={onToggleAuto}>
            <span className={`switch${auto ? " on" : ""}`} aria-hidden="true" />
            Hands-free {auto ? "on" : "off"}
          </button>
          <span className="toggle-static">
            {doneSets} sets logged
          </span>
        </div>
      </div>
    </div>
  );
}
