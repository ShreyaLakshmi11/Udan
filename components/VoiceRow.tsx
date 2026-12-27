"use client";

import VoiceInput from "./VoiceInput";

/**
 * The microphone on a tab that is not the session.
 *
 * One row, one look, one place on every tab, so the voice feels like the same
 * thing wherever she is. The screen owns the words; this only draws the row.
 */
export default function VoiceRow({
  name,
  greeting,
  title,
  sub,
  onVoice,
  onError,
  disabled,
}: {
  name: string;
  greeting: string;
  title: string;
  sub: string;
  onVoice: (text: string) => Promise<string | null> | string | null;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="card tab-voice">
      <VoiceInput
        onSay={onVoice}
        onError={onError}
        name={name}
        greeting={greeting}
        title={title}
        disabled={disabled}
      />
      <span className="tab-voice-main">
        <span className="tab-voice-title">{title}</span>
        <span className="tab-voice-sub">{sub}</span>
      </span>
    </div>
  );
}
