"use client";

import { LANGS, type Lang } from "@/lib/lang";

/**
 * Voice language picker. The screen stays English; this only changes what the
 * coach listens for and speaks.
 */
export default function LangPicker({
  value,
  onChange,
}: {
  value: Lang;
  onChange: (lang: Lang) => void;
}) {
  return (
    <div className="lang-block">
      <span className="field-label">Coach voice</span>
      <div className="lang-row" role="radiogroup" aria-label="Coach voice language">
        {LANGS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={value === l.id}
            className={`lang-chip${value === l.id ? " on" : ""}`}
            onClick={() => onChange(l.id)}
          >
            <span className="lang-native">{l.native}</span>
            <span className="lang-label">{l.label}</span>
          </button>
        ))}
      </div>
      <p className="hint">You speak this language. Everything on screen stays in English.</p>
    </div>
  );
}
