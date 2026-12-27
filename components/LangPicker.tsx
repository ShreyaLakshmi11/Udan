"use client";

import { LANGS, type Lang } from "@/lib/lang";

/**
 * Voice language. The screen stays English; this only changes what the coach
 * listens for and speaks.
 */
export default function LangPicker({
  value,
  onChange,
  langAuto,
  setLangAuto,
  compact = false,
}: {
  value: Lang;
  onChange: (lang: Lang) => void;
  langAuto: boolean;
  setLangAuto: (auto: boolean) => void;
  /** Tighter pills for a dense screen; the hint line is dropped. */
  compact?: boolean;
}) {
  return (
    <div>
      <div
        className={`chips${compact ? " compact" : ""}`}
        role="radiogroup"
        aria-label="Coach voice language"
      >
        <button
          type="button"
          role="radio"
          aria-checked={langAuto}
          className={`chip${langAuto ? " on" : ""}`}
          onClick={() => setLangAuto(true)}
        >
          Auto detect
        </button>
        {LANGS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={!langAuto && value === l.id}
            className={`chip${!langAuto && value === l.id ? " on" : ""}`}
            onClick={() => {
              setLangAuto(false);
              onChange(l.id);
            }}
          >
            {l.label}
          </button>
        ))}
      </div>
      {compact ? null : (
        <p className="hint" style={{ marginTop: 8 }}>
          {langAuto
            ? "The first thing you say in a session sets the language, and it stays that way until the session ends. The greeting is in English."
            : `The coach speaks ${LANGS.find((l) => l.id === value)?.label ?? ""} every turn, for the whole session. It will not switch on its own.`}
        </p>
      )}
    </div>
  );
}
