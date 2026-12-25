"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import DoneScreen from "./DoneScreen";
import { type MicState } from "./MicButton";
import PlanScreen from "./PlanScreen";
import SessionScreen from "./SessionScreen";
import SetupScreen from "./SetupScreen";
import { getExercise } from "@/lib/exercises";
import { LINES, type Line } from "@/lib/lines";
import { speak, stopSpeaking, unlockAudio } from "@/lib/player";
import { extensionForMime, VoiceRecorder } from "@/lib/recorder";
import { toWav16kMono } from "@/lib/wav";
import { loadHistory, saveSession } from "@/lib/storage";
import type { CoachResponse, HistoryEntry, SessionPlan, SessionState } from "@/lib/types";

type Screen = "setup" | "plan" | "session" | "done";

export default function UdanApp() {
  const [screen, setScreen] = useState<Screen>("setup");
  const [keyConfigured, setKeyConfigured] = useState(true);
  const [goal, setGoal] = useState("");
  const [building, setBuilding] = useState(false);
  const [plan, setPlan] = useState<SessionPlan | null>(null);
  const [state, setState] = useState<SessionState | null>(null);
  const [finished, setFinished] = useState<SessionState | null>(null);
  const [mic, setMic] = useState<MicState>("idle");
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState("");
  const [coach, setCoach] = useState<Line | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restLeft, setRestLeft] = useState(0);
  const [restTotal, setRestTotal] = useState(0);
  const [auto, setAuto] = useState(true);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const stateRef = useRef<SessionState | null>(null);
  const micRef = useRef<MicState>("idle");
  const autoRef = useRef(true);
  const turnsRef = useRef<{ said: string; reply: string }[]>([]);
  const recRef = useRef<VoiceRecorder | null>(null);
  const missesRef = useRef(0);
  const restTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  /* ---------- boot ---------- */

  useEffect(() => {
    mountedRef.current = true;
    setHistory(loadHistory());

    fetch("/api/health")
      .then((r) => r.json())
      .then((d: { keyConfigured?: boolean }) => setKeyConfigured(Boolean(d.keyConfigured)))
      .catch(() => setKeyConfigured(true));

    return () => {
      mountedRef.current = false;
      if (restTimerRef.current) window.clearInterval(restTimerRef.current);
      void recRef.current?.cancel();
      stopSpeaking();
    };
  }, []);

  const setSession = useCallback((next: SessionState | null) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /** setMic + micRef together: the ref must be right for the very next line of code. */
  function changeMic(next: MicState) {
    micRef.current = next;
    setMic(next);
  }

  /* ---------- voice out ---------- */

  /** Speaks the Tamil line. The English line is already on screen. */
  async function say(spoken: string) {
    if (!spoken) return;
    changeMic("speaking");
    try {
      await speak(spoken);
    } catch {
      if (mountedRef.current) {
        setError("Voice unavailable. Check the Sarvam key and your connection.");
      }
    } finally {
      if (mountedRef.current) changeMic("idle");
    }
  }

  /* ---------- rest timer ---------- */

  function startRest(sec: number, next: Line | null) {
    setRestTotal(sec);
    setRestLeft(sec);
    if (restTimerRef.current) window.clearInterval(restTimerRef.current);
    const end = Date.now() + sec * 1000;

    restTimerRef.current = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (!mountedRef.current) return;
      setRestLeft(left);
      if (left <= 0) {
        if (restTimerRef.current) window.clearInterval(restTimerRef.current);
        restTimerRef.current = null;
        setRestTotal(0);
        void (async () => {
          if (next) {
            setCoach(next);
            await say(next.ta);
          }
          if (autoRef.current) void startListening();
        })();
      }
    }, 200);
  }

  /* ---------- finish ---------- */

  function finishUp(finalState: SessionState) {
    if (restTimerRef.current) window.clearInterval(restTimerRef.current);
    restTimerRef.current = null;
    setRestLeft(0);
    setRestTotal(0);
    void recRef.current?.cancel();
    recRef.current = null;
    changeMic("idle");
    setFinished(finalState);
    setHistory(saveSession(finalState));
    setScreen("done");
  }

  /* ---------- the coaching turn ---------- */

  async function handleSaid(text: string) {
    const current = stateRef.current;
    if (!current) return;

    setHeard(text);
    setError(null);
    changeMic("thinking");

    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: current, said: text, history: turnsRef.current }),
      });
      const data = (await res.json()) as CoachResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "The coach did not answer");

      setSession(data.state);
      setCoach({ en: data.turn.reply_en, ta: data.turn.reply_ta });
      turnsRef.current = [...turnsRef.current, { said: text, reply: data.turn.reply_en }].slice(-8);

      await say(data.turn.reply_ta);

      if (data.state.phase === "done") {
        finishUp(data.state);
        return;
      }
      if (data.restSec > 0) {
        startRest(data.restSec, data.next);
        return;
      }
      if (autoRef.current) void startListening();
    } catch (err) {
      if (!mountedRef.current) return;
      changeMic("idle");
      setError(err instanceof Error ? err.message : "Something went wrong. Say it again.");
    }
  }

  /* ---------- listening ---------- */

  async function finishListening() {
    const rec = recRef.current;
    if (!rec || !rec.isRecording) return;
    changeMic("thinking");
    const clip = await rec.stop();
    recRef.current = null;

    // Nothing above the speech threshold: don't spend an API call on silence,
    // which is exactly what an upstream 400 "no speech" would have been.
    if (!clip.blob || clip.blob.size < 1200 || !clip.hadSpeech) {
      changeMic("idle");
      missesRef.current += 1;
      setError("Didn't catch that. Speak right after the mic lights up.");
      if (autoRef.current && missesRef.current < 3) {
        window.setTimeout(() => void startListening(), 700);
      }
      return;
    }
    missesRef.current = 0;

    try {
      // Sarvam takes wav/mp3/pcm only, so convert on the phone before uploading.
      changeMic("preparing");
      const converted = await toWav16kMono(clip.blob);

      const form = new FormData();
      form.append("audio", converted.blob, `clip.${extensionForMime(converted.mime)}`);

      const res = await fetch("/api/stt", { method: "POST", body: form });
      const data = (await res.json()) as { transcript?: string; error?: string; detail?: string };
      if (!res.ok) {
        const detail = (data.detail || "").slice(0, 180);
        throw new Error(
          `${data.error || `Speech to text failed (${res.status})`}${detail ? ` — ${detail}` : ""}`,
        );
      }

      const text = (data.transcript || "").trim();
      if (!text) {
        changeMic("idle");
        setError("Heard the audio, but no words came back. Try again, a little louder.");
        if (autoRef.current && missesRef.current < 3) {
          window.setTimeout(() => void startListening(), 600);
        }
        return;
      }
      await handleSaid(text);
    } catch (err) {
      if (!mountedRef.current) return;
      changeMic("idle");
      setError(err instanceof Error ? err.message : "Couldn't hear that.");
    }
  }

  async function startListening() {
    const current = stateRef.current;
    if (!current || current.phase === "done") return;
    if (recRef.current?.isRecording) return;
    if (micRef.current === "thinking" || micRef.current === "speaking") return;

    if (!VoiceRecorder.supported()) {
      setError("This browser can't use the mic. Open it in Chrome.");
      return;
    }

    setError(null);
    try {
      const rec = new VoiceRecorder();
      rec.onLevel = (l) => setLevel(l);
      rec.onAutoStop = () => void finishListening();
      recRef.current = rec;
      await rec.start();
      changeMic("listening");
    } catch {
      changeMic("idle");
      setError("Microphone blocked. Allow it in your browser settings and try again.");
    }
  }

  /* ---------- plan ---------- */

  async function build() {
    setBuilding(true);
    setError(null);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, history }),
      });
      const data = (await res.json()) as { plan?: SessionPlan; error?: string };
      if (!res.ok || !data.plan) throw new Error(data.error || "Could not build the plan");
      setPlan(data.plan);
      setScreen("plan");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not build the plan.");
    } finally {
      setBuilding(false);
    }
  }

  async function startSession() {
    if (!plan) return;
    const initial: SessionState = {
      plan,
      block: 0,
      set: 1,
      phase: "ready",
      log: [],
      swaps: [],
      startedAt: new Date().toISOString(),
    };
    turnsRef.current = [];
    setSession(initial);
    setCoach(null);
    setHeard("");
    setError(null);
    setRestLeft(0);
    setRestTotal(0);
    setScreen("session");

    await unlockAudio();

    const first = plan.blocks[0];
    const ex = getExercise(first.exerciseId);
    const intro = LINES.intro(
      { en: plan.title_en, ta: plan.title_ta },
      { en: ex?.name_en || "", ta: ex?.name_ta || "" },
      first.sets,
      first.reps,
    );
    setCoach(intro);
    await say(intro.ta);
    if (autoRef.current) void startListening();
  }

  /* ---------- controls ---------- */

  function onMic() {
    if (micRef.current === "listening") {
      void finishListening();
      return;
    }
    if (micRef.current === "speaking") {
      stopSpeaking();
      changeMic("idle");
      if (autoRef.current) void startListening();
      return;
    }
    if (micRef.current === "thinking") return;
    void startListening();
  }

  async function quickAction(action: "skip" | "finish") {
    const current = stateRef.current;
    if (!current) return;
    if (recRef.current?.isRecording) {
      await recRef.current.cancel();
      recRef.current = null;
    }
    changeMic("thinking");
    setError(null);
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: current, said: "", action }),
      });
      const data = (await res.json()) as CoachResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "The coach did not answer");
      setSession(data.state);
      setCoach({ en: data.turn.reply_en, ta: data.turn.reply_ta });
      turnsRef.current = [...turnsRef.current, { said: action, reply: data.turn.reply_en }].slice(-8);
      await say(data.turn.reply_ta);
      if (data.state.phase === "done") {
        finishUp(data.state);
        return;
      }
      if (data.restSec > 0) {
        startRest(data.restSec, data.next);
        return;
      }
      if (autoRef.current) void startListening();
    } catch (err) {
      changeMic("idle");
      setError(err instanceof Error ? err.message : "That did not work.");
    }
  }

  function onRepeat() {
    if (recRef.current?.isRecording) {
      void recRef.current.cancel();
      recRef.current = null;
      changeMic("idle");
    }
    if (coach) void say(coach.ta);
  }

  function onToggleAuto() {
    const next = !autoRef.current;
    autoRef.current = next;
    setAuto(next);
    if (!next && recRef.current?.isRecording) void finishListening();
  }

  function onNewSession() {
    setScreen("setup");
    setPlan(null);
    setSession(null);
    setFinished(null);
    setCoach(null);
    setHeard("");
    setError(null);
  }

  /* ---------- render ---------- */

  return (
    <main className="app" data-mic={mic} data-screen={screen}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">Udan</span>
          <span className="brand-sub">Tamil voice coach</span>
        </div>
        <span className="status-pill">
          <span className={`dot${keyConfigured ? "" : " warn"}`} />
          {keyConfigured ? "Sarvam ready" : "Key needed"}
        </span>
      </header>

      {screen === "setup" && (
        <SetupScreen
          goal={goal}
          setGoal={setGoal}
          onBuild={() => void build()}
          building={building}
          keyConfigured={keyConfigured}
          history={history}
          error={error}
          onError={setError}
        />
      )}

      {screen === "plan" && plan && (
        <PlanScreen plan={plan} onStart={() => void startSession()} onAgain={() => void build()} building={building} />
      )}

      {screen === "session" && state && (
        <SessionScreen
          state={state}
          coach={coach}
          heard={heard}
          mic={mic}
          level={level}
          restLeft={restLeft}
          restTotal={restTotal}
          auto={auto}
          error={error}
          onMic={onMic}
          onRepeat={onRepeat}
          onSkip={() => void quickAction("skip")}
          onFinish={() => void quickAction("finish")}
          onSay={(text) => void handleSaid(text)}
          onToggleAuto={onToggleAuto}
        />
      )}

      {screen === "done" && finished && <DoneScreen state={finished} onNew={onNewSession} />}
    </main>
  );
}
