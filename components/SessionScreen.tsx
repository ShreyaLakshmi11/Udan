"use client";

import { useState, type ReactNode } from "react";
import Ring from "./Ring";
import Mascot, { type MascotState } from "./Mascot";
import Words from "./Words";
import EquipmentIcon from "./EquipmentIcon";
import MicButton, { type MicState } from "./MicButton";
import { GROUP_EN, getExercise, nameEn } from "@/lib/exercises";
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
  mic,
  level,
  restLeft,
  restTotal,
  timerLeft,
  timerTotal,
  timerRunning,
  auto,
  error,
  onMic,
  onRepeat,
  onSkip,
  onFinish,
  onSay,
  onToggleAuto,
  onTimerToggle,
  cameraOn,
  onToggleCamera,
  camera,
  micPaused,
}: {
  state: SessionState;
  coach: Line | null;
  heard: string;
  mic: MicState;
  level: number;
  restLeft: number;
  restTotal: number;
  timerLeft: number;
  timerTotal: number;
  timerRunning: boolean;
  auto: boolean;
  error: string | null;
  onMic: () => void;
  onRepeat: () => void;
  onSkip: () => void;
  onFinish: () => void;
  onSay: (text: string) => void;
  onToggleAuto: () => void;
  onTimerToggle: () => void;
  cameraOn: boolean;
  onToggleCamera: () => void;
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

  const label =
    micPaused
      ? "Mic paused. Tap to resume"
      : mic === "listening"
      ? "Listening — just talk"
      : mic === "preparing"
        ? "Preparing audio…"
        : mic === "thinking"
          ? "Thinking…"
          : mic === "speaking"
            ? "Udan is speaking…"
            : resting
              ? `Rest ${restLeft}s`
              : auto
                ? "Listening — just talk"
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
        <div className={`progress-wrap${pct >= 100 ? " full" : ""}`}>
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="counter">
          {state.block + 1}/{state.plan.blocks.length} · {doneSets}/{totalSets} sets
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
            <EquipmentIcon equipment={ex.equipment} size={46} />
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

        {!resting && timerTotal > 0 && (
          <div className={`timer-row${timerRunning ? " running" : ""}`}>
            <button
              type="button"
              className={`timer-btn${timerRunning ? " on" : ""}`}
              onClick={onTimerToggle}
              aria-label={timerRunning ? "Pause set timer" : "Start set timer"}
            >
              {timerRunning ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="4.5" width="4" height="15" rx="1.4" />
                  <rect x="14" y="4.5" width="4" height="15" rx="1.4" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7 4.5l12 7.5-12 7.5z" />
                </svg>
              )}
            </button>
            <div className="timer-main">
              <Ring value={timerTotal > 0 ? timerLeft / timerTotal : 0} size={54} stroke={4} tone={timerRunning ? "accent" : "ok"}>
                <span className="timer-num">{mmss(timerLeft)}</span>
              </Ring>
            </div>
            <span className="timer-label">{timerRunning ? "SET TIMER" : "SAY READY"}</span>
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

      {cameraOn && camera}

      <div className="mascot-row">
        <Mascot
          state={
            (mic === "listening"
              ? "listening"
              : mic === "thinking" || mic === "preparing"
                ? "thinking"
                : mic === "speaking"
                  ? "speaking"
                  : resting
                    ? "rest"
                    : "idle") as MascotState
          }
          size={56}
        />
      </div>

      <div className="talk">
        {heard && <div className="bubble said">{heard}</div>}
        {coach && <div className="bubble coach"><Words text={coach.en} /></div>}
      </div>

      <div className="dock">
        <MicButton state={mic} level={level} restPct={restPct} onClick={onMic} />
        <div className="mic-label">{mic === "idle" && !resting ? <strong>{label}</strong> : label}</div>

        <div className={`listen-row${micPaused ? " paused" : ""}`}>
          <span className="level-meter" aria-hidden="true">
            <span style={{ width: `${Math.max(3, Math.round(level * 100))}%` }} />
          </span>
          <span className="listen-note">
            {micPaused
              ? "The phone paused the mic. One tap brings it back."
              : mic === "listening"
                ? auto
                  ? "Always listening · no tap needed"
                  : "Tap the mic, then talk"
                : mic === "speaking"
                  ? "Playing the coach"
                  : mic === "thinking" || mic === "preparing"
                    ? "Working on what you said"
                    : resting
                      ? "Rest. It listens again when the set starts"
                      : "Mic idle"}
          </span>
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

        <div className="toggles">
          <button type="button" className="toggle" onClick={onToggleAuto}>
            <span className={`switch${auto ? " on" : ""}`} aria-hidden="true" />
            Hands-free {auto ? "on" : "off"}
          </button>
          <button type="button" className="toggle" onClick={onToggleCamera}>
            <span className={`switch${cameraOn ? " on" : ""}`} aria-hidden="true" />
            Camera {cameraOn ? "on" : "off"}
          </button>
        </div>
      </div>
    </div>
  );
}
