"use client";

import { useState } from "react";
import { getExercise, nameEn } from "@/lib/exercises";
import type { SessionPlan } from "@/lib/types";

export type CoachMode = "voice" | "camera";

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true">
      <rect x="2.5" y="6.5" width="13" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="M15.5 11l5-3v8l-5-3z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * One choice before the mic opens: the coach listens, or the camera watches.
 *
 * They never run together. The camera needs a propped phone and a whole body in
 * frame, so it says that here rather than discovering it mid-set.
 */
export default function ModePicker({
  plan,
  name,
  onPick,
  onBack,
}: {
  plan: SessionPlan;
  name: string;
  onPick: (mode: CoachMode) => void;
  onBack: () => void;
}) {
  const [mode, setMode] = useState<CoachMode>("voice");
  const first = plan.blocks[0] ? getExercise(plan.blocks[0].exerciseId) : undefined;
  const firstName = first ? nameEn(first) : "the first exercise";
  const greeting = name ? `${name}, ` : "";

  return (
    <div>
      <h1 className="screen-title">How should I coach this one?</h1>
      <p className="screen-sub">
        {greeting}
        {plan.blocks.length} exercises, starting with {firstName}. Pick one way to be watched. It stays
        that way for the whole session.
      </p>

      <div className="mode-list" role="radiogroup" aria-label="Coaching mode">
                  <button
            type="button"
            role="radio"
            aria-checked={mode === "voice"}
            className={`mode-card${mode === "voice" ? " on" : ""}`}
            onClick={() => setMode("voice")}
          >
            <span className="mode-icon"><MicIcon /></span>
            <span className="mode-main">
              <span className="mode-name">Voice only</span>
              <span className="mode-desc">
                Talk to it. Say the reps when you finish a set, say skip or finish when you need to.
              </span>
              <span className="mode-needs">Works anywhere. Nothing to prop up.</span>
            </span>
            <span className="mode-tick" aria-hidden="true" />
          </button>

                  <button
            type="button"
            role="radio"
            aria-checked={mode === "camera"}
            className={`mode-card${mode === "camera" ? " on" : ""}`}
            onClick={() => setMode("camera")}
          >
            <span className="mode-icon"><CameraIcon /></span>
            <span className="mode-main">
              <span className="mode-name">Camera</span>
              <span className="mode-desc">
                It watches your form and counts reps out loud. Still talks to you the whole way.
              </span>
              <span className="mode-needs">
                Needs a propped-up phone, your whole body in frame, and decent light.
              </span>
            </span>
            <span className="mode-tick" aria-hidden="true" />
          </button>
      </div>

      <div className="mode-note">
        {mode === "camera"
          ? "Set the phone on the floor or a bench about 2 to 3 metres back, then step into frame. If the camera cannot see you, it will say so and the voice carries on."
          : "The mic opens when you start, and it keeps listening. Nothing to tap between sets."}
      </div>

      <button type="button" className="btn btn-primary" onClick={() => onPick(mode)}>
        {mode === "camera" ? "Start with camera" : "Start with voice"}
      </button>

      <button type="button" className="btn btn-quiet" onClick={onBack}>
        Back to the plan
      </button>
    </div>
  );
}
