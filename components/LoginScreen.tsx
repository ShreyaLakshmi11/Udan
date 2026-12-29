"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_DIFFICULTY, DIFFICULTIES, difficultyOption, type Difficulty } from "@/lib/difficulty";
import { storedProfileFor } from "@/lib/storage";

/**
 * The way in.
 *
 * There is no account behind this: no password, no email, nothing to recover.
 * The username is a local profile name that also keys this browser's session
 * history, so two people sharing a phone each see their own sets. The screen
 * says all of that out loud rather than implying security it does not have.
 *
 * The level is picked here, on the way in, because the very first session
 * should already be built for the person doing it. Profile carries the same
 * three chips, so moving up a level later is one tap.
 */
export default function LoginScreen({
  initial,
  initialWeight,
  initialLevel,
  onEnter,
}: {
  initial: string;
  /** Her weight from a previous profile step, if she gave one. */
  initialWeight: number | null;
  /** The level already saved on this phone, so switching back keeps it. */
  initialLevel: Difficulty;
  onEnter: (username: string, weightKg: number | null, level: Difficulty) => void;
}) {
  const [value, setValue] = useState(initial);
  const [weight, setWeight] = useState(initialWeight === null ? "" : String(initialWeight));
  const [level, setLevel] = useState<Difficulty>(initialLevel);
  /** Once she types a weight or taps a level, the boxes stop following the name. */
  const [weightTouched, setWeightTouched] = useState(false);
  const [levelTouched, setLevelTouched] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 380);
    return () => window.clearTimeout(t);
  }, []);

  const clean = value.trim().slice(0, 24);
  const switching = initial.trim().length > 0;
  // One optional number, checked against a human range. Blank stays blank.
  const weightNumber = Number(weight.replace(",", "."));
  const weightKg =
    weight.trim() && Number.isFinite(weightNumber) && weightNumber >= 25 && weightNumber <= 250
      ? Math.round(weightNumber * 10) / 10
      : null;

  /**
   * A different username is a different person.
   *
   * The weight and the level boxes follow the name as it is typed: a name this
   * phone already knows brings its own numbers back, a new name starts empty
   * instead of inheriting the last person's weight and level. Anything she has
   * typed herself wins over both.
   */
  useEffect(() => {
    if (!clean) return;
    const same = clean === initial.trim();
    const saved = same
      ? { weightKg: initialWeight, difficulty: initialLevel }
      : storedProfileFor(clean);
    if (!weightTouched) setWeight(saved.weightKg === null ? "" : String(saved.weightKg));
    if (!levelTouched) setLevel(saved.difficulty ?? DEFAULT_DIFFICULTY);
  }, [clean, initial, initialWeight, initialLevel, weightTouched, levelTouched]);

  const enter = () => {
    if (!clean) return;
    inputRef.current?.blur();
    onEnter(clean, weightKg, level);
  };

  return (
    <div className="login">
      <p className="login-kicker">Udan · உடன்</p>
      <h1 className="name-title">{switching ? "Switch profile" : "Who's training?"}</h1>
      <p className="name-sub">
        {switching
          ? "Enter a different username and this phone starts a clean history for them."
          : "Pick a username and you are in. It stays on this phone and it keeps each person's sessions apart."}
      </p>

      <div className="name-field">
        <input
          ref={inputRef}
          className="name-input"
          value={value}
          maxLength={24}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="username"
          aria-label="Username"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") enter();
          }}
        />
        <span className="name-preview">{clean ? `In as ${clean}` : "No password needed"}</span>
      </div>

      <div className="name-field weight-field">
        <input
          className="name-input"
          value={weight}
          inputMode="decimal"
          enterKeyHint="go"
          placeholder="weight in kg"
          aria-label="Weight in kilograms, optional"
          onChange={(e) => {
            setWeightTouched(true);
            setWeight(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 5));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") enter();
          }}
        />
        <span className="name-preview">
          {weightKg !== null ? "Used for your protein and calories" : "Optional, for your food targets"}
        </span>
      </div>

      <div className="name-field level-field">
        <span className="field-label">Training level</span>
        <div className="seg" role="radiogroup" aria-label="Training level">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={level === d.id}
              className={level === d.id ? "on" : ""}
              onClick={() => {
                setLevelTouched(true);
                setLevel(d.id);
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
        <span className="name-preview">{difficultyOption(level).note}</span>
      </div>

      <button type="button" className="btn btn-primary" onClick={enter} disabled={!clean}>
        {switching ? `Switch to ${clean || "someone else"}` : "Start training"}
      </button>
    </div>
  );
}
