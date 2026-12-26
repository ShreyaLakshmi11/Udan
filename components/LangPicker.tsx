"use client";

import { LANGS, type Lang } from "@/lib/lang";

/**
 * Voice language picker. The screen stays English; this only changes what the
 * coach listens for and speaks.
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
  /** On the first screen the chips speak for themselves; no note under them. */
  compact?: boolean;
}) {
  return (
    <div className="lang-block">
      <span className="field-label">Coach voice</span>
      <div className="lang-row" role="radiogroup" aria-label="Coach voice language">
        <button
          type="button"
          role="radio"
          aria-checked={langAuto}
          className={`lang-chip${langAuto ? " on" : ""}`}
          onClick={() => setLangAuto(true)}
        >
          <span className="lang-native">Auto</span>
          <span className="lang-label">Detect</span>
        </button>
        {LANGS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={value === l.id}
            className={`lang-chip${!langAuto && value === l.id ? " on" : ""}`}
            onClick={() => {
              setLangAuto(false);
              onChange(l.id);
            }}
          >
            <span className="lang-native">{l.native}</span>
            <span className="lang-label">{l.label}</span>
          </button>
        ))}
      </div>
      {!compact && <p className="hint">You speak this language. Everything on screen stays in English.</p>}
    </div>
  );
}
