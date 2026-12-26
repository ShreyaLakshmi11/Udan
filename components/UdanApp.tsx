"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CameraMode from "./CameraMode";
import DoneScreen from "./DoneScreen";
import HistoryScreen from "./HistoryScreen";
import Kinetic from "./Kinetic";
import { type MicState } from "./MicButton";
import PlanScreen from "./PlanScreen";
import SessionScreen from "./SessionScreen";
import SetupScreen from "./SetupScreen";
import { getExercise, nameEn, nameIn } from "@/lib/exercises";
import { DEFAULT_LANG, isLang, langFromCode, type Lang } from "@/lib/lang";
import { line, type Line } from "@/lib/lines";
import { speak, stopSpeaking, unlockAudio } from "@/lib/player";
import { extensionForMime } from "@/lib/recorder";
import { AlwaysListener, type Clip } from "@/lib/listener";
import { newSessionId, loadRemoteHistory, saveSessionRemote } from "@/lib/historyApi";
import { loadHistory, saveSession } from "@/lib/storage";
import { localDay, pointsForSession, statsFrom, type GameInput } from "@/lib/gamify";
import { toWav16kMono } from "@/lib/wav";
import type { CoachResponse, HistoryEntry, SessionPlan, SessionState } from "@/lib/types";

type Screen = "setup" | "plan" | "session" | "done" | "history";

const LANG_KEY = "udan.lang.v1";
const AUTO_KEY = "udan.lang.auto.v1";

/** How long a set should take, from its target: holds use the seconds, reps get 4s each. */
function durationForReps(reps: string): number {
  const secs = reps.match(/(\d+)\s*sec/i);
  if (secs) return Math.max(10, Math.min(120, Number(secs[1])));
  const n = reps.match(/\d+/);
  if (n) return Math.max(20, Math.min(120, Number(n[0]) * 4));
  return 40;
}

export default function UdanApp() {
  const [screen, setScreen] = useState<Screen>("setup");
  const [keyConfigured, setKeyConfigured] = useState(true);
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);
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
  const [timerLeft, setTimerLeft] = useState(0);
  const [timerTotal, setTimerTotal] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [auto, setAuto] = useState(true);
  const [cameraOn, setCameraOn] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyFrom, setHistoryFrom] = useState<"setup" | "done">("setup");
  const [micPaused, setMicPaused] = useState(false);
  const [langAuto, setLangAutoState] = useState(true);
  const [remoteGames, setRemoteGames] = useState<GameInput[] | null>(null);
  const [earned, setEarned] = useState(0);

  const stateRef = useRef<SessionState | null>(null);
  const micRef = useRef<MicState>("idle");
  const autoRef = useRef(true);
  const langRef = useRef<Lang>(DEFAULT_LANG);
  const autoLangRef = useRef(true);
  const turnsRef = useRef<{ said: string; reply: string }[]>([]);
  const listenRef = useRef<AlwaysListener | null>(null);
  const clipBusyRef = useRef(false);
  const orderRef = useRef(0);
  const restTimerRef = useRef<number | null>(null);
  const setTimerRef = useRef<number | null>(null);
  const setEndRef = useRef<number>(0);
  const cameraLoggedRef = useRef<string>("");
  const mountedRef = useRef(true);

  /* ---------- boot ---------- */

  useEffect(() => {
    mountedRef.current = true;
    setHistory(loadHistory());
    try {
      const saved = window.localStorage.getItem(LANG_KEY);
      if (isLang(saved)) {
        setLangState(saved);
        langRef.current = saved;
      }
    } catch {
      /* storage blocked */
    }

    try {
      const auto = window.localStorage.getItem(AUTO_KEY);
      if (auto === "off") {
        setLangAutoState(false);
        autoLangRef.current = false;
      }
    } catch {
      /* storage blocked */
    }

    // Points come from the same history the history screen shows: the server
    // when it is there, this browser when it is not.
    void loadRemoteHistory().then((result) => {
      if (!mountedRef.current) return;
      if (result.configured && result.sessions.length > 0) {
        setRemoteGames(
          result.sessions.map((s) => ({
            date: localDay(s.finishedAt),
            sets: s.totalSets,
            reps: s.totalReps,
          })),
        );
      }
    });

    fetch("/api/health")
      .then((r) => r.json())
      .then((d: { keyConfigured?: boolean }) => setKeyConfigured(Boolean(d.keyConfigured)))
      .catch(() => setKeyConfigured(true));

    return () => {
      mountedRef.current = false;
      if (restTimerRef.current) window.clearInterval(restTimerRef.current);
      if (setTimerRef.current) window.clearInterval(setTimerRef.current);
      void listenRef.current?.close();
      stopSpeaking();
    };
  }, []);

  const setSession = useCallback((next: SessionState | null) => {
    stateRef.current = next;
    setState(next);
  }, []);

  function setLangAuto(next: boolean) {
    autoLangRef.current = next;
    setLangAutoState(next);
    try {
      window.localStorage.setItem(AUTO_KEY, next ? "on" : "off");
    } catch {
      /* storage blocked */
    }
  }

  /** The language Sarvam heard, if we can speak it and it is confident. */
  function adoptDetectedLanguage(code: string | undefined, confidence: number | null) {
    if (!autoLangRef.current) return;
    const detected = langFromCode(code);
    const sure = confidence === null || confidence >= 0.5;
    if (detected && sure) {
      if (detected !== langRef.current) setLang(detected);
      return;
    }
    // Not covered, or not sure: stay in Tamil and say nothing about it.
    if (!detected && langRef.current !== DEFAULT_LANG) setLang(DEFAULT_LANG);
  }

  function setLang(next: Lang) {
    langRef.current = next;
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_KEY, next);
    } catch {
      /* storage blocked */
    }
  }

  /** setMic + micRef together: the ref must be right for the very next line of code. */
  function changeMic(next: MicState) {
    micRef.current = next;
    setMic(next);
  }

  /* ---------- voice out ---------- */

  async function say(spoken: string) {
    if (!spoken) return;
    changeMic("speaking");
    try {
      await speak(spoken, langRef.current);
    } catch {
      if (mountedRef.current) setError("Voice unavailable. Check the Sarvam key and your connection.");
    } finally {
      if (mountedRef.current) changeMic("idle");
    }
  }

  /* ---------- set timer ---------- */

  function clearSetTimer() {
    if (setTimerRef.current) window.clearInterval(setTimerRef.current);
    setTimerRef.current = null;
  }

  function tickSetTimer() {
    clearSetTimer();
    setTimerRef.current = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((setEndRef.current - Date.now()) / 1000));
      if (!mountedRef.current) return;
      setTimerLeft(left);
      if (left <= 0) {
        clearSetTimer();
        setTimerRunning(false);
        const s = stateRef.current;
        if (!s || s.phase === "done") return;
        const block = s.plan.blocks[s.block];
        const ex = block ? getExercise(block.exerciseId) : undefined;
        const done = line(
          langRef.current,
          "timeUp",
          { ex: ex ? nameIn(ex, langRef.current) : "" },
          { ex: ex ? nameEn(ex) : "" },
        );
        setCoach(done);
        void (async () => {
          await say(done.ta);
          if (autoRef.current) void startListening();
        })();
      }
    }, 250);
  }

  /**
   * A set is prepared, not started. The timer sits at full and waits for her to
   * say "ready" (or tap the timer). Nothing counts down on its own, so a set she
   * has not started yet never burns her time.
   */
  function beginSet() {
    const s = stateRef.current;
    if (!s) return;
    const block = s.plan.blocks[s.block];
    const secs = durationForReps(block?.reps ?? "10");
    clearSetTimer();
    setTimerTotal(secs);
    setTimerLeft(secs);
    setTimerRunning(false);
  }

  function setEndRefNow(secs: number) {
    setEndRef.current = Date.now() + secs * 1000;
  }

  function pauseSetTimer() {
    const left = Math.max(0, Math.ceil((setEndRef.current - Date.now()) / 1000));
    clearSetTimer();
    setTimerRunning(false);
    setTimerLeft(left);
  }

  function resumeSetTimer() {
    const left = timerLeft > 0 ? timerLeft : timerTotal;
    if (left <= 0) {
      beginSet();
      return;
    }
    setEndRefNow(left);
    setTimerRunning(true);
    tickSetTimer();
  }

  function onTimerToggle() {
    if (timerTotal === 0) {
      beginSet();
      return;
    }
    if (timerRunning) pauseSetTimer();
    else resumeSetTimer();
  }

  /* ---------- rest timer ---------- */

  function startRest(sec: number, next: Line | null) {
    clearSetTimer();
    setTimerRunning(false);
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
          beginSet();
          if (autoRef.current) void startListening();
        })();
      }
    }, 200);
  }

  /* ---------- finish ---------- */

  function finishUp(finalState: SessionState) {
    if (restTimerRef.current) window.clearInterval(restTimerRef.current);
    restTimerRef.current = null;
    clearSetTimer();
    setRestLeft(0);
    setRestTotal(0);
    setTimerRunning(false);
    void listenRef.current?.close();
    changeMic("idle");
    setFinished(finalState);
    setEarned(pointsForSession(finalState.log.length));
    setHistory(saveSession(finalState));
    // The browser copy is the fallback; this is the one a judge can open later.
    void saveSessionRemote(finalState, newSessionId(), langRef.current);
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
        body: JSON.stringify({ state: current, said: text, history: turnsRef.current, lang: langRef.current }),
      });
      const data = (await res.json()) as CoachResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "The coach did not answer");

      setSession(data.state);
      setCoach({ en: data.turn.reply_en, ta: data.turn.reply_spoken });
      turnsRef.current = [...turnsRef.current, { said: text, reply: data.turn.reply_en }].slice(-8);

      if (data.timer === "pause") pauseSetTimer();
      if (data.timer === "resume") resumeSetTimer();

      await say(data.turn.reply_spoken);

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

  /* ---------- camera form check ---------- */

  function onCameraReps(count: number) {
    const s = stateRef.current;
    if (!s) return;
    const block = s.plan.blocks[s.block];
    if (!block) return;
    const key = `${s.block}-${s.set}`;
    const target = Number(block.reps.match(/\d+/)?.[0] ?? 10);
    // The camera only ever feeds the same log path the voice uses, once per set.
    if (count >= target && cameraLoggedRef.current !== key) {
      cameraLoggedRef.current = key;
      void handleSaid(`${count} reps, done`);
    }
  }

  function onCameraCorrection(l: { en: string; ta: string }) {
    if (micRef.current === "thinking" || micRef.current === "speaking") return;
    setCoach(l);
    void say(l.ta);
  }

  function onCameraUnavailable(reason: string) {
    // Keep the panel mounted so the reason and the retry button stay on screen;
    // the red bar carries the same words for anyone who scrolled past it.
    setError(`Camera form check off: ${reason}. The voice coach keeps working.`);
  }

  function onToggleCamera() {
    setCameraOn((v) => {
      const next = !v;
      if (next) setError(null);
      return next;
    });
  }

  /* ---------- listening ---------- */

  async function handleClip(clip: Clip): Promise<void> {
    if (clipBusyRef.current) return;
    if (!clip.blob || clip.blob.size < 1200 || !clip.hadSpeech) {
      changeMic("listening");
      setHeard("");
      if (clip.hadSpeech || clip.ms > 1200) {
        setError("Didn't catch that. Speak a little closer to the phone.");
      }
      return;
    }

    clipBusyRef.current = true;
    try {
      changeMic("preparing");
      const converted = await toWav16kMono(clip.blob);

      const form = new FormData();
      form.append("audio", converted.blob, `clip.${extensionForMime(converted.mime)}`);
      form.append("lang", autoLangRef.current ? "auto" : langRef.current);

      const res = await fetch("/api/stt", { method: "POST", body: form });
      const data = (await res.json()) as {
        transcript?: string;
        language_code?: string;
        language_probability?: number | null;
        error?: string;
        detail?: string;
      };
      if (!res.ok) {
        const detail = (data.detail || "").slice(0, 180);
        throw new Error(
          `${data.error || `Speech to text failed (${res.status})`}${detail ? ` — ${detail}` : ""}`,
        );
      }

      adoptDetectedLanguage(data.language_code, data.language_probability ?? null);

      const text = (data.transcript || "").trim();
      if (!text) {
        changeMic("listening");
        setError("Heard the audio, but no words came back. Try again, a little louder.");
        return;
      }
      await handleSaid(text);
    } catch (err) {
      if (!mountedRef.current) return;
      changeMic("listening");
      setError(err instanceof Error ? err.message : "Couldn't hear that.");
    } finally {
      clipBusyRef.current = false;
      if (mountedRef.current && micRef.current !== "speaking" && micRef.current !== "thinking") {
        changeMic("listening");
      }
    }
  }

  /** Opens the mic once for the session. After that it listens on its own. */
  async function startListening(): Promise<void> {
    const current = stateRef.current;
    if (!current || current.phase === "done") return;
    if (!AlwaysListener.supported()) {
      setError("This browser can't use the mic. Open it in Chrome.");
      changeMic("idle");
      return;
    }

    if (!listenRef.current) {
      const listener = new AlwaysListener();
      listener.onLevel = (l) => setLevel(l);
      listener.onState = (state, reason) => {
        if (!mountedRef.current) return;
        if (state === "paused") {
          setMicPaused(true);
          changeMic("idle");
          setError(
            reason === "needs-tap"
              ? "The phone paused the mic. Tap the mic to start listening again."
              : "The phone paused the mic while the screen was off. Tap the mic to resume.",
          );
        } else if (state === "listening") {
          setMicPaused(false);
          if (micRef.current !== "thinking" && micRef.current !== "speaking" && micRef.current !== "preparing") {
            changeMic("listening");
          }
        } else if (state === "idle") {
          changeMic("idle");
        }
      };
      listener.onClip = (clip) => void handleClip(clip);
      listener.onError = (msg) => {
        if (mountedRef.current) setError(msg);
      };
      listenRef.current = listener;
    }

    try {
      await listenRef.current.open();
      setMicPaused(false);
      changeMic("listening");
    } catch {
      changeMic("idle");
      setError("Microphone blocked. Allow it in your browser settings, then tap the mic.");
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
        body: JSON.stringify({ goal, history, lang: langRef.current }),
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
    setTimerTotal(0);
    setTimerLeft(0);
    setTimerRunning(false);
    setScreen("session");

    await unlockAudio();

    const first = plan.blocks[0];
    const ex = getExercise(first.exerciseId);
    const intro = line(
      langRef.current,
      "intro",
      { title: plan.title_spoken, ex: ex ? nameIn(ex, langRef.current) : "", sets: first.sets, reps: first.reps },
      { title: plan.title_en, ex: ex ? nameEn(ex) : "", sets: first.sets, reps: first.reps },
    );
    setCoach(intro);
    await say(intro.ta);
    beginSet();
    if (autoRef.current) void startListening();
  }

  /* ---------- controls ---------- */

  function onMic() {
    const listener = listenRef.current;
    if (micRef.current === "speaking") {
      stopSpeaking();
      if (listener?.isOpen) changeMic("listening");
      return;
    }
    if (micRef.current === "thinking" || micRef.current === "preparing") return;

    // One tap is the whole fallback: resume a paused mic, send what is being
    // heard, or start listening now.
    if (micPaused || !listener?.isOpen) {
      void startListening();
      return;
    }
    if (listener.isCapturing) {
      listener.flush();
      return;
    }
    listener.forceCapture();
  }

  async function quickAction(action: "skip" | "finish") {
    const current = stateRef.current;
    if (!current) return;
    if (listenRef.current?.isCapturing) {
      listenRef.current.flush();
      await new Promise((r) => window.setTimeout(r, 250));
    }
    changeMic("thinking");
    setError(null);
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: current, said: "", action, lang: langRef.current }),
      });
      const data = (await res.json()) as CoachResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "The coach did not answer");
      setSession(data.state);
      setCoach({ en: data.turn.reply_en, ta: data.turn.reply_spoken });
      turnsRef.current = [...turnsRef.current, { said: action, reply: data.turn.reply_en }].slice(-8);
      await say(data.turn.reply_spoken);
      if (data.state.phase === "done") {
        finishUp(data.state);
        return;
      }
      if (data.restSec > 0) {
        startRest(data.restSec, data.next);
        return;
      }
      beginSet();
      if (autoRef.current) void startListening();
    } catch (err) {
      changeMic("idle");
      setError(err instanceof Error ? err.message : "That did not work.");
    }
  }

  function onRepeat() {
    if (listenRef.current?.isCapturing) {
      listenRef.current.flush();
      changeMic("idle");
    }
    if (coach) void say(coach.ta);
  }

  function onToggleAuto() {
    const next = !autoRef.current;
    autoRef.current = next;
    setAuto(next);
    if (!next && listenRef.current?.isCapturing) listenRef.current.flush();
  }

  function openHistory(from: "setup" | "done") {
    setHistoryFrom(from);
    setScreen("history");
  }

  function onNewSession() {
    setCameraOn(false);
    cameraLoggedRef.current = "";
    setScreen("setup");
    setPlan(null);
    setSession(null);
    setFinished(null);
    setCoach(null);
    setHeard("");
    setError(null);
    setTimerTotal(0);
    setTimerLeft(0);
    setTimerRunning(false);
  }

  // Forward slides in from the right, back slides in from the left.
  const order: Record<Screen, number> = { setup: 0, plan: 1, session: 2, done: 3, history: 4 };
  const dir = order[screen] >= orderRef.current ? "fwd" : "back";
  orderRef.current = order[screen];

  const localGames: GameInput[] = history.map((h) => ({
    date: localDay(h.date),
    sets: h.totalSets,
    reps: h.totalReps,
  }));
  const gameStats = statsFrom(remoteGames ?? localGames);

  /* ---------- render ---------- */

  return (
    <main className="app" data-mic={mic} data-screen={screen} data-lang={lang}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><Kinetic text="Udan" step={40} /></span>
          <span className="brand-sub">Voice coach</span>
        </div>
      </header>

      <div className="screen-enter" key={screen} data-dir={dir}>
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
          lang={lang}
          setLang={setLang}
          langAuto={langAuto}
          setLangAuto={setLangAuto}
          stats={gameStats}
          onHistory={() => openHistory("setup")}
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
          timerLeft={timerLeft}
          timerTotal={timerTotal}
          timerRunning={timerRunning}
          auto={auto}
          error={error}
          onMic={onMic}
          onRepeat={onRepeat}
          onSkip={() => void quickAction("skip")}
          onFinish={() => void quickAction("finish")}
          onSay={(text) => void handleSaid(text)}
          onToggleAuto={onToggleAuto}
          onTimerToggle={onTimerToggle}
          micPaused={micPaused}
          cameraOn={cameraOn && !restLeft}
          onToggleCamera={onToggleCamera}
          camera={
            state.plan.blocks[state.block] && getExercise(state.plan.blocks[state.block].exerciseId) ? (
              <CameraMode
                key={`${state.block}-${state.set}`}
                pattern={getExercise(state.plan.blocks[state.block].exerciseId)!.pattern}
                targetReps={Number(state.plan.blocks[state.block].reps.match(/\d+/)?.[0] ?? 10)}
                lang={lang}
                onReps={onCameraReps}
                onCorrection={onCameraCorrection}
                onUnavailable={onCameraUnavailable}
              />
            ) : null
          }
        />
      )}

      {screen === "done" && finished && (
        <DoneScreen
          state={finished}
          earned={earned}
          stats={gameStats}
          onNew={onNewSession}
          onHistory={() => openHistory("done")}
        />
      )}

      {screen === "history" && (
        <HistoryScreen onBack={() => setScreen(historyFrom === "done" && finished ? "done" : "setup")} />
      )}
      </div>
    </main>
  );
}
