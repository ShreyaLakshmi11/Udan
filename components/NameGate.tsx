"use client";

import { useEffect, useRef, useState } from "react";

/**
 * First use: a name and nothing else.
 *
 * Saved in this browser (lib/device.ts), used to greet her out loud and to sign
 * the reward screen. No account, no email, no password, and one field she can
 * skip.
 */
export default function NameGate({
  initial,
  onSave,
  onSkip,
}: {
  initial: string;
  onSave: (name: string) => void;
  onSkip: () => void;
}) {
  const [value, setValue] = useState(initial);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 420);
    return () => window.clearTimeout(t);
  }, []);

  const clean = value.trim().slice(0, 24);
  const first = clean.split(/\s+/)[0] || "";

  function save() {
    if (!clean) return;
    onSave(clean);
  }

  return (
    <div className="name-screen">
      <div className="name-kicker">First things first</div>
      <h1 className="name-title">What should I call you?</h1>
      <p className="name-sub">
        So the coach can say hello properly. It stays on this phone, and you can change it later.
      </p>

      <div className="name-field">
        <input
          ref={inputRef}
          className="name-input"
          value={value}
          maxLength={24}
          autoComplete="given-name"
          enterKeyHint="done"
          placeholder="Your name"
          aria-label="Your name"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
          }}
        />
        <span className="name-preview">{first ? `Hello ${first}` : "Hello…"}</span>
      </div>

      <button type="button" className="btn btn-primary" onClick={save} disabled={!clean}>
        {first ? `That's me, ${first}` : "Continue"}
      </button>

      <button type="button" className="btn btn-quiet" onClick={onSkip}>
        Skip for now
      </button>

      <p className="footer-note">
        A name is all it stores. No email, no password, nothing to log in to.
      </p>
    </div>
  );
}
