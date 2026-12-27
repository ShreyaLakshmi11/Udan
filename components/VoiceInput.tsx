"use client";

import { useCallback, useRef, useState } from "react";
import { extensionForMime, VoiceRecorder } from "@/lib/recorder";
import { toWav16kMono } from "@/lib/wav";

/**
 * A small mic button that records one clip, sends it to /api/stt and hands the
 * transcript back. Used on the setup screen so she can state her goal by voice.
 */
export default function VoiceInput({
  onText,
  onError,
  disabled,
  title = "Speak your goal",
}: {
  onText: (text: string) => void;
  onError: (message: string) => void;
  disabled?: boolean;
  title?: string;
}) {
  const recRef = useRef<VoiceRecorder | null>(null);
  const [listening, setListening] = useState(false);
  const [working, setWorking] = useState(false);

  const finish = useCallback(async () => {
    const rec = recRef.current;
    if (!rec) return;
    setListening(false);
    setWorking(true);
    try {
      const clip = await rec.stop();
      recRef.current = null;

      if (!clip.blob || clip.blob.size < 1200 || !clip.hadSpeech) {
        onError("Didn't catch that. Tap the mic and speak right after it lights up.");
        return;
      }

      const converted = await toWav16kMono(clip.blob);

      const form = new FormData();
      form.append("audio", converted.blob, `clip.${extensionForMime(converted.mime)}`);

      const res = await fetch("/api/stt", { method: "POST", body: form });
      const data = (await res.json()) as { transcript?: string; error?: string; detail?: string };
      if (!res.ok) {
        const detail = (data.detail || "").slice(0, 180);
        throw new Error(`${data.error || `Speech to text failed (${res.status})`}${detail ? ` — ${detail}` : ""}`);
      }

      const text = (data.transcript || "").trim();
      if (!text) {
        onError("Heard the audio, but no words came back. Try again, a little louder.");
        return;
      }
      onText(text);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Microphone failed");
    } finally {
      setWorking(false);
    }
  }, [onError, onText]);

  const toggle = useCallback(async () => {
    if (working) return;
    if (listening) {
      void finish();
      return;
    }
    if (!VoiceRecorder.supported()) {
      onError("This browser can't use the mic. Open it in Chrome.");
      return;
    }
    try {
      const rec = new VoiceRecorder();
      rec.onAutoStop = () => void finish();
      recRef.current = rec;
      await rec.start();
      setListening(true);
    } catch {
      onError("Microphone blocked. Allow it in your browser settings and try again.");
    }
  }, [finish, listening, onError, working]);

  return (
    <button
      type="button"
      className={`btn-voice${listening ? " on" : ""}`}
      onClick={toggle}
      disabled={disabled || working}
      aria-label={title}
      title={title}
    >
      {working ? (
        <div className="spinner" aria-hidden="true" />
      ) : listening ? (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="7" y="7" width="10" height="10" rx="2.5" fill="#ffb020" />
        </svg>
      ) : (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="9" y="2.5" width="6" height="11" rx="3" fill="currentColor" />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 17.5V21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </button>
  );
}
