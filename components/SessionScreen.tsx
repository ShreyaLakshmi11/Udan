"use client";

import { useState } from "react";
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
  started,
  needsTap,
  onStart,
  onRetry,
  onStop,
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
  /** False until she has given the one tap that opens the microphone. */
  started: boolean;
  /** The microphone needs a tap: it was paused, refused or it errored. */
  needsTap: boolean;
  onStart: () => void;
  onRetry: () => void;
  /** End the session here: mic closed, voice stopped, back to Workouts. */
  onStop: () => void;
  micPaused: boolean;
}) {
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
    !started && !micPaused
      ? "Tap the mic to start"
      : micPaused
      ? "Mic paused. Tap the mic to resume"
      : mic === "listening"
        ? resting
          ? "Listening again when the set starts"
          : "Listening. Just talk."
        : mic === "preparing"
          ? "Getting your words"
          : mic === "thinking"
            ? "Working out what you said"
            : mic === "speaking"
              ? "Udan is speaking"
              : resting
                ? `Rest ${restLeft}s`
                : auto
                  ? "Listening. Just talk."
                  : "Hands-free off";

  if (!block || !ex) {
    return <h1 className="screen-title">Session done</h1>;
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
          <button type="button" className="stop-btn" onClick={onStop}>
            Stop
          </button>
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
            <EquipmentIcon equipment={ex.equipment} size={40} />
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
            <div className="dose-num">
              {block.reps}
              {block.unit === "sec" ? <em>s</em> : null}
            </div>
            <div className="dose-label">{block.unit === "sec" ? "SECONDS" : "REPS"}</div>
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
                size={54}
                stroke={4}
                tone={timerRunning ? "accent" : "ok"}
              >
                <span className="timer-num">{mmss(timerLeft)}</span>
              </Ring>
            </div>
            <div className="timer-side">
              <span className="timer-label">
                {timerRunning ? "SET TIMER RUNNING" : "SAY \u201cREADY\u201d TO START THE SET"}
              </span>
            </div>
          </div>
        )}

        <div className="steps compact">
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

      {/* The microphone is the product, so it gets the centre of the screen. */}
      <div className={`voice-stage${resting ? " resting" : ""}`} data-state={mic}>
        <MicButton
          state={mic}
          level={meter.level}
          restPct={restPct}
          onClick={onRetry}
          disabled={!needsTap}
          size="hero"
        />
        <div className="voice-label">
          <span className={`voice-dot ${mic}`} aria-hidden="true" />
          <span>{label}</span>
        </div>
        {!started && (
          <p className="talk-first">
            You talk, you don&apos;t tap. Tap the blue button once, then say{" "}
            <strong>&ldquo;ready&rdquo;</strong>.
          </p>
        )}
        <LevelMeter info={meter} mic={mic} paused={micPaused} barsOnly />
        {(micPaused || meter.silent) && (
          <div className="voice-warn">
            {micPaused
              ? "The phone paused the mic. Tap the mic to bring it back."
              : "The mic is open but hearing nothing. Check it is not covered."}
          </div>
        )}
      </div>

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

      <div className="dock">
        <div className="listen-note">
          {!started
            ? "Voice only. One tap, then your voice runs the whole session."
            : needsTap
              ? "The microphone needs a tap to come back. Everything else is voice."
              : mic === "speaking"
                ? "Playing the coach"
                : mic === "thinking" || mic === "preparing"
                  ? "Working on what you said"
                  : resting
                    ? "Rest. It listens again when the set starts"
                    : "Always listening. No tap needed."}
        </div>

        {!started && (
          <button type="button" className="btn btn-primary" onClick={onStart}>
            Tap once to start talking
          </button>
        )}
        {started && needsTap && (
          <button type="button" className="btn btn-ghost" onClick={onRetry}>
            Tap to restart the mic
          </button>
        )}
      </div>
    </div>
  );
}
