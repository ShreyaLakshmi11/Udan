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
          The coach answers in whatever language you spoke. Picking one sets the voice for clips the mic cannot place.
        </p>
      )}
    </div>
  );
}
