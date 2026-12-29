"use client";

import { useState } from "react";
import LangPicker from "./LangPicker";
import { DIFFICULTIES, difficultyOption, type Difficulty } from "@/lib/difficulty";
import type { Lang } from "@/lib/lang";
import type { GameStats } from "@/lib/gamify";
import VoiceRow from "./VoiceRow";
import { profileGreeting } from "@/lib/tabVoice";

export type ThemeChoice = "system" | "light" | "dark";

/**
 * Her setup, in one place: name, training level, appearance, voice language,
 * and the evening reminder.
 * Everything here is stored on the device, so there is nothing to log in to.
 */
export default function ProfileTab({
  name,
  onEditName,
  difficulty,
  setDifficulty,
  theme,
  setTheme,
  lang,
  setLang,
  langAuto,
  setLangAuto,
  stats,
  onOpenHistory,
  onOpenOwner,
  onLogOut,
  weightKg,
  onSaveWeight,
  reminderOn,
  setReminderOn,
  onVoice,
  onVoiceError,
}: {
  name: string;
  onEditName: () => void;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  theme: ThemeChoice;
  setTheme: (t: ThemeChoice) => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  langAuto: boolean;
  setLangAuto: (a: boolean) => void;
  stats: GameStats;
  onOpenHistory: () => void;
  onOpenOwner: () => void;
  onLogOut: () => void;
  weightKg: number | null;
  onSaveWeight: (kg: number | null) => void;
  /** The evening reminder, on by default at 6 pm. */
  reminderOn: boolean;
  setReminderOn: (on: boolean) => void;
  onVoice: (text: string) => Promise<string | null> | string | null;
  onVoiceError: (message: string) => void;
}) {
  const [editingWeight, setEditingWeight] = useState(false);
  const [weightDraft, setWeightDraft] = useState(weightKg === null ? "" : String(weightKg));

  function commitWeight() {
    const n = Number(weightDraft.replace(",", "."));
    const clean = Number.isFinite(n) && n >= 25 && n <= 250 ? Math.round(n * 10) / 10 : null;
    onSaveWeight(clean);
    setEditingWeight(false);
  }

  return (
    <div>
      <h1 className="screen-title">Profile</h1>
      <p className="screen-sub">
        Level {stats.level} · {stats.levelName} · {stats.points} points
      </p>

      <div className="section-head">
        <span className="section-title">You</span>
      </div>
      <div className="card">
        <div className="row" style={{ paddingTop: 0 }}>
          <span>Name</span>
          <button type="button" className="link-btn" onClick={onEditName}>
            {name || "Add your name"}
          </button>
        </div>
        <div className="row">
          <span>History</span>
          <button type="button" className="link-btn" onClick={onOpenHistory}>
            Open
          </button>
        </div>
        <div className="row">
          <span>Weight</span>
          {editingWeight ? (
            <span className="weight-edit">
              <input
                className="input weight-input"
                value={weightDraft}
                inputMode="decimal"
                aria-label="Weight in kilograms"
                onChange={(e) => setWeightDraft(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 5))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitWeight();
                }}
              />
              <button type="button" className="link-btn" onClick={commitWeight}>
                Save
              </button>
            </span>
          ) : (
            <button type="button" className="link-btn" onClick={() => setEditingWeight(true)}>
              {weightKg !== null ? `${weightKg} kg` : "Add"}
            </button>
          )}
        </div>
        <div className="row">
          <span>Daily reminder</span>
          <button type="button" className="link-btn" onClick={() => setReminderOn(!reminderOn)}>
            {reminderOn ? "On, 6 pm" : "Off"}
          </button>
        </div>
        <div className="row" style={{ paddingBottom: 0, borderBottom: 0 }}>
          <span>Log out of this name</span>
          <button type="button" className="link-btn" onClick={onLogOut}>
            Log out
          </button>
        </div>
      </div>

      <div className="section-head">
        <span className="section-title">Training level</span>
      </div>
      <div className="seg" role="radiogroup" aria-label="Training level">
        {DIFFICULTIES.map((d) => (
          <button
            key={d.id}
            type="button"
            role="radio"
            aria-checked={difficulty === d.id}
            className={difficulty === d.id ? "on" : ""}
            onClick={() => setDifficulty(d.id)}
          >
            {d.label}
          </button>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 8 }}>
        {difficultyOption(difficulty).note} Finished Beginner? Pick the next level here and every
        plan after this is built for it.
      </p>

      <div className="section-head">
        <span className="section-title">Appearance</span>
      </div>
      <div className="seg" role="radiogroup" aria-label="Appearance">
        {(["system", "light", "dark"] as ThemeChoice[]).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={theme === t}
            className={theme === t ? "on" : ""}
            onClick={() => setTheme(t)}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      <div className="section-head">
        <span className="section-title">Coach voice</span>
      </div>
      <LangPicker value={lang} onChange={setLang} langAuto={langAuto} setLangAuto={setLangAuto} />

      <VoiceRow
        name={name}
        greeting={profileGreeting(name)}
        title="Change it by voice"
        sub="Dark mode. Beginner. Speak Tamil."
        onVoice={onVoice}
        onError={onVoiceError}
      />

      <div className="section-head owner-head">
        <span className="section-title">Owner</span>
      </div>
      <div className="card">
        <div className="row" style={{ paddingTop: 0, paddingBottom: 0, borderBottom: 0 }}>
          <span>Owner view</span>
          <button type="button" className="link-btn" onClick={onOpenOwner}>
            Passcode
          </button>
        </div>
      </div>

      <p className="footer-note">
        Udan is a training assistant, not medical advice.
      </p>
    </div>
  );
}
