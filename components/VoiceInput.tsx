"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlwaysListener, type Clip } from "@/lib/listener";
import { prefetch, speak, stopSpeaking } from "@/lib/player";
import { extensionForMime } from "@/lib/recorder";
import { toWav16kMono } from "@/lib/wav";

/**
 * The voice on the setup screen.
 *
 * It is the same microphone as the session, not a second one: the same
 * AlwaysListener, the same half-duplex gate, the same barge-in, the same player.
 * The only difference is what it does with the words - here they fill the goal
 * box instead of logging a set.
 *
 * Tapping it is a conversation, not a recording: Udan greets her by name and
 * asks what she is training, then listens, and keeps listening. A second tap
 * stops it; it never replays the greeting.
 */
export default function VoiceInput({
  onText,
  onSay,
  onError,
  disabled,
  title = "Talk to Udan",
  name = "",
  greeting,
}: {
  /** The words, for a screen that just wants the text (the goal box). */
  onText?: (text: string) => void;
  /** The words, for a screen that wants to answer. The reply is spoken. */
  onSay?: (text: string) => Promise<string | null> | string | null;
  onError: (message: string) => void;
  disabled?: boolean;
  title?: string;
  name?: string;
  /** What it says first. Built by the screen, because only the screen knows. */
  greeting?: string;
}) {
  const [state, setState] = useState<"idle" | "opening" | "listening" | "thinking" | "speaking">("idle");
  const listenerRef = useRef<AlwaysListener | null>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const clipRef = useRef<(clip: Clip) => void>(() => undefined);

  const hello =
    greeting ??
    (name.trim()
      ? `Hello ${name.trim()}. What are you training today?`
      : "What are you training today?");

  useEffect(() => {
    mountedRef.current = true;
    // Fetch the greeting while the screen is still idle, so the tap is followed
    // by a voice rather than by a round trip.
    prefetch(hello, "en");
    return () => {
      mountedRef.current = false;
      void listenerRef.current?.close();
      listenerRef.current = null;
    };
  }, [hello]);

  /** Speak, with the gate shut, exactly as the session does. */
  const say = useCallback(async (text: string) => {
    const listener = listenerRef.current;
    listener?.setMuted(true);
    if (mountedRef.current) setState("speaking");
    try {
      await speak(text, "en");
    } catch {
      /* the device voice already tried; the screen still works */
    } finally {
      listener?.setMuted(false);
      if (mountedRef.current) setState(listener?.isOpen ? "listening" : "idle");
    }
  }, []);

  const handleClip = useCallback(
    async (clip: Clip) => {
      if (busyRef.current) return;
      if (!clip.blob || clip.blob.size < 600 || !clip.hadSpeech) {
        if (mountedRef.current && listenerRef.current?.isOpen) setState("listening");
        return;
      }
      busyRef.current = true;
      try {
        if (mountedRef.current) setState("thinking");
        const converted = await toWav16kMono(clip.blob);
        const form = new FormData();
        form.append("audio", converted.blob, `clip.${extensionForMime(converted.mime)}`);
        form.append("lang", "auto");

        const res = await fetch("/api/stt", { method: "POST", body: form });
        const data = (await res.json()) as { transcript?: string; error?: string; detail?: string };
        if (!res.ok) {
          const detail = (data.detail || "").slice(0, 160);
          throw new Error(`${data.error || `Speech to text failed (${res.status})`}${detail ? ` — ${detail}` : ""}`);
        }
        const text = (data.transcript || "").trim();
        if (!text) {
          onError("Didn't catch that. Say it again.");
          return;
        }
        onText?.(text);
        // The screen answers when it has something to say; otherwise say it
        // back, so she knows it landed without looking at the phone.
        const reply = onSay ? await onSay(text) : `Got it. ${text}.`;
        if (reply) await say(reply);
      } catch (err) {
        onError(err instanceof Error ? err.message : "Microphone failed");
      } finally {
        busyRef.current = false;
        if (mountedRef.current && listenerRef.current?.isOpen) setState("listening");
      }
    },
    [onError, onSay, onText, say],
  );

  useEffect(() => {
    clipRef.current = (clip) => void handleClip(clip);
  }, [handleClip]);

  const start = useCallback(async () => {
    if (!AlwaysListener.supported()) {
      onError("This browser can't use the mic. Open it in Chrome.");
      return;
    }
    const listener = new AlwaysListener();
    listener.onClip = (clip) => clipRef.current(clip);
    listener.onError = (message) => onError(message);
    listener.onBarge = () => {
      // She talked over the coach: stop it and take her turn.
      stopSpeaking();
      listener.setMuted(false);
      if (mountedRef.current && !busyRef.current) setState("listening");
    };
    listener.onState = (next) => {
      // A phone that dims its screen suspends the audio context; bring it back
      // by ourselves instead of asking for a tap.
      if (next === "paused") window.setTimeout(() => void listener.resumeIfSuspended(), 300);
    };
    listenerRef.current = listener;
    setState("opening");
    try {
      await listener.open();
    } catch {
      listenerRef.current = null;
      setState("idle");
      onError("Microphone blocked. Allow it in your browser settings and try again.");
      return;
    }
    if (!mountedRef.current) return;
    setState("listening");
    await say(hello);
  }, [hello, onError, say]);

  const stop = useCallback(() => {
    stopSpeaking();
    void listenerRef.current?.close();
    listenerRef.current = null;
    setState("idle");
  }, []);

  const toggle = useCallback(() => {
    if (disabled) return;
    if (state === "idle") void start();
    else stop();
  }, [disabled, start, state, stop]);

  const busy = state === "thinking" || state === "opening";

  return (
    <button
      type="button"
      className={`btn-voice${state === "listening" ? " on" : ""}`}
      onClick={toggle}
      disabled={disabled || busy}
      aria-label={state === "idle" ? title : "Stop the microphone"}
      title={state === "idle" ? title : "Stop the microphone"}
      aria-pressed={state !== "idle"}
    >
      {busy ? (
        <div className="spinner" aria-hidden="true" />
      ) : state === "listening" ? (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" />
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
