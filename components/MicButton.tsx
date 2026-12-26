"use client";

import type { CSSProperties } from "react";

export type MicState = "idle" | "listening" | "preparing" | "thinking" | "speaking" | "error";

function MicIcon() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M5.5 11a6.5 6.5 0 0 0 13 0"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M12 17.5V21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" />
    </svg>
  );
}

export default function MicButton({
  state,
  level,
  restPct,
  onClick,
  disabled,
}: {
  state: MicState;
  level: number;
  restPct: number;
  onClick: () => void;
  disabled?: boolean;
}) {
  const pct = Math.round(
    Math.max(0, Math.min(100, restPct > 0 ? restPct : state === "listening" ? level * 100 : 0)),
  );

  return (
    <div className="mic-shell" style={{ "--pct": `${pct}%` } as CSSProperties}>
      <div className="mic-ring" aria-hidden="true" />
      {state === "listening" && (
        <span
          className="level-ring"
          aria-hidden="true"
          style={
            {
              transform: `scale(${(1 + Math.min(0.55, level * 0.6)).toFixed(3)})`,
              opacity: 0.2 + Math.min(0.7, level * 1.1),
            } as CSSProperties
          }
        />
      )}
      <button
        type="button"
        className={`mic-btn ${state}${state === "idle" ? " idle-pulse" : ""}`}
        style={
          state === "listening"
            ? ({ transform: `scale(${(1 + Math.min(0.12, level * 0.12)).toFixed(3)})` } as CSSProperties)
            : undefined
        }
        onClick={onClick}
        disabled={disabled}
        aria-label={state === "listening" ? "Stop listening" : "Start listening"}
      >
        {state === "thinking" || state === "preparing" ? (
          <div className="spinner" aria-hidden="true" />
        ) : state === "speaking" ? (
          <div className="bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        ) : state === "listening" ? (
          <StopIcon />
        ) : (
          <MicIcon />
        )}
      </button>
    </div>
  );
}
