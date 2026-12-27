"use client";

import type { CSSProperties } from "react";

export type MicState = "idle" | "listening" | "preparing" | "thinking" | "speaking" | "error";

function MicIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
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

/**
 * The microphone, in two sizes.
 *
 * `hero` is the one on the session screen: the biggest object on the page, so
 * it is obvious what you talk to. It carries the state in its shape as well as
 * its colour - a slow breath when it is waiting, a ring that moves with the
 * actual input level while it listens, a turning dashed ring while it thinks,
 * and animated bars while the coach speaks. Nothing moves for decoration.
 *
 * `compact` is the original 46px control, kept for any screen that needs the
 * mic in a corner.
 */
export default function MicButton({
  state,
  level,
  restPct,
  onClick,
  disabled,
  size = "compact",
}: {
  state: MicState;
  level: number;
  restPct: number;
  onClick: () => void;
  disabled?: boolean;
  size?: "compact" | "hero";
}) {
  const hero = size === "hero";
  const lvl = Math.max(0, Math.min(1, level));
  const pct = Math.round(
    Math.max(0, Math.min(100, restPct > 0 ? restPct : state === "listening" ? level * 100 : 0)),
  );
  const busy = state === "thinking" || state === "preparing";

  return (
    <div
      className={`mic-shell${hero ? " hero" : ""} mic-${state}`}
      style={{ "--pct": `${pct}%`, "--lvl": lvl.toFixed(3) } as CSSProperties}
    >
      {hero && <span className="mic-halo" aria-hidden="true" />}
      {hero && restPct > 0 && <span className="mic-rest-ring" aria-hidden="true" />}
      {hero && state === "listening" && (
        <>
          <span className="mic-live-ring near" aria-hidden="true" />
          <span className="mic-live-ring far" aria-hidden="true" />
        </>
      )}
      <div className="mic-ring" aria-hidden="true" />
      <button
        type="button"
        className={`mic-btn ${state}${hero ? " hero" : ""}${state === "idle" ? " idle-pulse" : ""}`}
        style={
          state === "listening" && !hero
            ? ({ transform: `scale(${(1 + Math.min(0.12, level * 0.12)).toFixed(3)})` } as CSSProperties)
            : undefined
        }
        onClick={onClick}
        disabled={disabled}
        aria-label={state === "listening" ? "Stop listening" : "Start listening"}
      >
        {busy ? (
          <div className="spinner" aria-hidden="true" />
        ) : state === "speaking" ? (
          <div className={`bars${hero ? " hero-bars" : ""}`} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        ) : (
          <MicIcon size={hero ? 46 : 34} />
        )}
      </button>
    </div>
  );
}
