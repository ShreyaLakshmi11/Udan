"use client";

import type { CSSProperties } from "react";
import type { MeterInfo } from "@/lib/listener";
import type { MicState } from "./MicButton";

const BARS = 14;

/**
 * The microphone, made visible.
 *
 * A dead mic and a quiet room look the same on a phone, which is exactly how a
 * "ready" that never lands feels. This shows the live level against the gate the
 * listener is actually using, and says in words which of the two it is.
 */
export default function LevelMeter({
  info,
  mic,
  paused,
  note,
  barsOnly = false,
}: {
  info: MeterInfo;
  mic: MicState;
  paused: boolean;
  /** Overrides the status line when the screen knows something better. */
  note?: string | null;
  /** Bars only: the screen already says the state in its own words. */
  barsOnly?: boolean;
}) {
  const level = Math.max(0, Math.min(1, info.level));
  const lit = Math.round(level * BARS);
  const gate = Math.round(Math.max(0, Math.min(1, info.threshold)) * BARS);

  const live = info.live && !paused;
  const hearing = info.hearing && live;
  const busy = mic === "thinking" || mic === "preparing";

  const status = note
    ? note
    : paused
      ? "Mic paused. Tap the mic to bring it back."
      : !live
        ? "Mic is off"
        : info.silent
          ? "Mic is open but hearing nothing. Check it is not covered or muted."
          : busy
            ? "Working on what you said"
            : hearing
              ? "Hearing you"
              : "Mic live, waiting for you";

  return (
    <div
      className={`meter${hearing ? " hearing" : ""}${live ? " live" : " dead"}${info.silent ? " silent" : ""}`}
      style={{ "--lvl": level, "--gate": Math.min(1, info.threshold) } as CSSProperties}
    >
      <div className="meter-bars" aria-hidden="true">
        {Array.from({ length: BARS }).map((_, i) => (
          <span
            key={i}
            className={`meter-bar${i < lit ? " on" : ""}${i < gate && !live ? " gate" : ""}`}
            style={{ transitionDelay: `${i * 6}ms` }}
          />
        ))}
      </div>
      {!barsOnly && (
        <div className="meter-status">
          <span className={`meter-dot${hearing ? " hot" : live ? " on" : ""}`} aria-hidden="true" />
          <span>{status}</span>
        </div>
      )}
    </div>
  );
}
