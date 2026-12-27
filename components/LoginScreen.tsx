"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The way in.
 *
 * There is no account behind this: no password, no email, nothing to recover.
 * The username is a local profile name that also keys this browser's session
 * history, so two people sharing a phone each see their own sets. The screen
 * says all of that out loud rather than implying security it does not have.
 */
export default function LoginScreen({
  initial,
  onEnter,
}: {
  initial: string;
  onEnter: (username: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 380);
    return () => window.clearTimeout(t);
  }, []);

  const clean = value.trim().slice(0, 24);
  const switching = initial.trim().length > 0;

  const enter = () => {
    if (!clean) return;
    inputRef.current?.blur();
    onEnter(clean);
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

      <button type="button" className="btn btn-primary" onClick={enter} disabled={!clean}>
        {switching ? `Switch to ${clean || "someone else"}` : "Start training"}
      </button>

      <p className="footer-note">
        A local profile, not an account. No password, no email, nothing to recover. Your sessions are
        saved in this browser under this username.
      </p>
    </div>
  );
}
