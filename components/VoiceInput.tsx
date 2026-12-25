"use client";

import { useCallback, useRef, useState } from "react";
import { VoiceRecorder } from "@/lib/recorder";

/**
 * A small mic button that records one clip, sends it to /api/stt and hands the
 * Tamil transcript back. Used on the setup screen so she can state her goal by
 * voice, exactly like the rest of the app.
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
      const blob = await rec.stop();
      if (!blob || blob.size < 1200) {
        onError("Didn't catch that. Try again.");
        return;
      }
      const form = new FormData();
      form.append("audio", blob, "clip.webm");
      const res = await fetch("/api/stt", { method: "POST", body: form });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Speech to text failed");
      const text = (data.transcript || "").trim();
      if (!text) {
        onError("Didn't catch that. Speak a little louder.");
        return;
      }
      onText(text);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Mic failed");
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
      onError("Microphone blocked. Allow it in your browser settings.");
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
          <rect x="9" y="2.5" width="6" height="11" rx="3" fill="#cfd8e3" />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0" stroke="#cfd8e3" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 17.5V21" stroke="#cfd8e3" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </button>
  );
}
