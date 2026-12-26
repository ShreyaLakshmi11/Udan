"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CameraMode from "./CameraMode";
import DoneScreen from "./DoneScreen";
import HistoryScreen from "./HistoryScreen";
import Logo from "./Logo";
import { type Muscle } from "@/lib/muscles";
import { planFromWeek, type WeekDay } from "@/lib/week";
import { type MicState } from "./MicButton";
import ModePicker, { type CoachMode } from "./ModePicker";
import NameGate from "./NameGate";
import PlanScreen from "./PlanScreen";
import SessionScreen from "./SessionScreen";
import WorkoutsTab from "./WorkoutsTab";
import PlanTab from "./PlanTab";
import ProgressTab from "./ProgressTab";
import ProfileTab, { type ThemeChoice } from "./ProfileTab";
import TabBar, { type Tab } from "./TabBar";
import { getExercise, nameEn, nameIn } from "@/lib/exercises";
import { DEFAULT_LANG, isLang, langFromCode, type Lang } from "@/lib/lang";
import { line, type Line } from "@/lib/lines";
import { speak, stopSpeaking, unlockAudio } from "@/lib/player";
import { extensionForMime } from "@/lib/recorder";
import { AlwaysListener, type Clip, type MeterInfo } from "@/lib/listener";
import { newSessionId, loadRemoteHistory, saveSessionRemote } from "@/lib/historyApi";
import { loadHistory, saveSession } from "@/lib/storage";
import { displayName, saveDisplayName } from "@/lib/device";
import { DEFAULT_DIFFICULTY, isDifficulty, type Difficulty } from "@/lib/difficulty";
import { localDay, pointsForSession, statsFrom, type GameInput } from "@/lib/gamify";
import { toWav16kMono } from "@/lib/wav";
import type { CoachResponse, HistoryEntry, SessionPlan, SessionState } from "@/lib/types";

type Screen = Tab | "name" | "builtPlan" | "mode" | "session" | "done" | "history";

const TABS: Tab[] = ["workouts", "plan", "progress", "profile"];
const isTab = (s: Screen): s is Tab => (TABS as string[]).includes(s);

/** Forward slides one way, back the other. The numbers are the order of the flow. */
const ORDER: Record<Screen, number> = {
  name: 0,
  workouts: 1,
  plan: 2,
  progress: 3,
  profile: 4,
  builtPlan: 5,
  mode: 6,
  session: 7,
  done: 8,
  history: 9,
};

const LANG_KEY = "udan.lang.v1";
const DIFF_KEY = "udan.difficulty.v1";
const THEME_KEY = "udan.theme.v1";


const AUTO_KEY = "udan.lang.auto.v1";
const EXIT_MS = 0;

const QUIET_METER: MeterInfo = { level: 0, threshold: 0.08, hearing: false, live: false, silent: false };

/** How long a set should take, from its target: holds use the seconds, reps get 4s each. */
function durationForReps(reps: string): number {
  const secs = reps.match(/(\d+)\s*sec/i);
  if (secs) return Math.max(10, Math.min(120, Number(secs[1])));
  const n = reps.match(/\d+/);
  if (n) return Math.max(20, Math.min(120, Number(n[0]) * 4));
  return 40;
}

export default function UdanApp() {
  const [view, setView] = useState<{ screen: Screen; dir: "fwd" | "back"; phase: "in" | "out" }>({
    screen: "workouts",
    dir: "fwd",
    phase: "in",
  });
  const [profileName, setProfileName] = useState("");
  const [difficulty, setDifficultyState] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const [theme, setThemeState] = useState<ThemeChoice>("system");
  const [systemDark, setSystemDark] = useState(false);
  const [focus, setFocus] = useState<Muscle[]>([]);
  const [simulate, setSimulate] = useState(false);
  const [keyConfigured, setKeyConfigured] = useState(true);
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);
  const [goal, setGoal] = useState("");
  const [building, setBuilding] = useState(false);
  const [plan, setPlan] = useState<SessionPlan | null>(null);
  const [mode, setMode] = useState<CoachMode>("voice");
  const [state, setState] = useState<SessionState | null>(null);
  const [finished, setFinished] = useState<SessionState | null>(null);
  const [mic, setMic] = useState<MicState>("idle");
  const [meter, setMeter] = useState<MeterInfo>(QUIET_METER);
  const [heard, setHeard] = useState("");
  const [heardLang, setHeardLang] = useState<Lang | null>(null);
  const [replyLang, setReplyLang] = useState<Lang | null>(null);
  const [coach, setCoach] = useState<Line | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restLeft, setRestLeft] = useState(0);
  const [restTotal, setRestTotal] = useState(0);
  const [timerLeft, setTimerLeft] = useState(0);
  const [timerTotal, setTimerTotal] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [auto, setAuto] = useState(true);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyFrom, setHistoryFrom] = useState<"setup" | "done">("setup");
  const [micPaused, setMicPaused] = useState(false);
  const [langAuto, setLangAutoState] = useState(true);
  const [remoteGames, setRemoteGames] = useState<GameInput[] | null>(null);
  const [earned, setEarned] = useState(0);

  const screen = view.screen;
  const viewRef = useRef(view);
  viewRef.current = view;
  const navTimer = useRef<number | null>(null);
  const afterNav = useRef<(() => void) | null>(null);

  const stateRef = useRef<SessionState | null>(null);
  const micRef = useRef<MicState>("idle");
  const autoRef = useRef(true);
  const langRef = useRef<Lang>(DEFAULT_LANG);
  const autoLangRef = useRef(true);
  const turnsRef = useRef<{ said: string; reply: string }[]>([]);
  const listenRef = useRef<AlwaysListener | null>(null);
  const clipBusyRef = useRef(false);
  const restTimerRef = useRef<number | null>(null);
  const setTimerRef = useRef<number | null>(null);
  const setEndRef = useRef<number>(0);
  const cameraLoggedRef = useRef<string>("");
  const mountedRef = useRef(true);
  const greetedRef = useRef(false);
  const confidentLangRef = useRef<Lang | null>(null);
  const meterAtRef = useRef(0);

  /* ---------- boot ---------- */

  useEffect(() => {
    mountedRef.current = true;
    try {
      setSimulate(new URLSearchParams(window.location.search).get("sim") === "1");
    } catch {
      /* no url */
    }
    setHistory(loadHistory());
    const saved = displayName();
    if (saved) setProfileName(saved);

    try {
      const stored = window.localStorage.getItem(LANG_KEY);
      if (isLang(stored)) {
        setLangState(stored);
        langRef.current = stored;
      }
    } catch {
      /* storage blocked */
    }

    // Appearance: the system decides unless she has chosen.
    try {
      const storedTheme = window.localStorage.getItem(THEME_KEY);
      if (storedTheme === "light" || storedTheme === "dark" || storedTheme === "system") {
        setThemeState(storedTheme);
      }
    } catch {
      /* storage blocked */
    }
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (mq) {
      setSystemDark(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
      mq.addEventListener?.("change", onChange);
    }

    try {
      const storedDiff = window.localStorage.getItem(DIFF_KEY);
      if (isDifficulty(storedDiff)) setDifficultyState(storedDiff);
    } catch {
      /* storage blocked */
    }

    try {
      const autoStored = window.localStorage.getItem(AUTO_KEY);
      if (autoStored === "off") {
        setLangAutoState(false);
        autoLangRef.current = false;
      }
    } catch {
      /* storage blocked */
    }

    // No name yet: that is the first screen, not a modal on top of the app.
    if (!saved) setView({ screen: "name", dir: "fwd", phase: "in" });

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
      if (navTimer.current) window.clearTimeout(navTimer.current);
      void listenRef.current?.close();
      stopSpeaking();
    };
  }, []);

  // The background drifts against the page, which is the cheapest depth cue
  // there is: one CSS variable, one layer, no layout work.
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        document.documentElement.style.setProperty("--scroll", String(window.scrollY || 0));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Day or night lives on <html>, so the ground, the overscroll and the browser
  // chrome all change together. "system" follows the device until she chooses.
  const dark = theme === "dark" || (theme === "system" && systemDark);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);

  /* ---------- navigation, with an exit ---------- */

  const go = useCallback((next: Screen, after?: () => void) => {
    const cur = viewRef.current.screen;
    if (next === cur) {
      if (after) after();
      return;
    }
    const dir: "fwd" | "back" = ORDER[next] >= ORDER[cur] ? "fwd" : "back";
    afterNav.current = after ?? null;
    if (navTimer.current) window.clearTimeout(navTimer.current);
    setView((v) => ({ ...v, phase: "out", dir }));
    navTimer.current = window.setTimeout(() => {
      const run = afterNav.current;
      afterNav.current = null;
      setView({ screen: next, dir, phase: "in" });
      window.scrollTo({ top: 0, behavior: "auto" });
      if (run) run();
    }, EXIT_MS);
  }, []);

  // Coming back from history (where the name can also be edited), pick up any change.
  useEffect(() => {
    const stored = displayName();
    if (stored !== profileName) setProfileName(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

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

  /**
   * The language Sarvam heard, and the one this turn is answered in.
   *
   * Auto used to require 0.5 confidence before it would switch, which meant a
   * short English phrase ("ready", "ten reps") was quietly answered in Tamil:
   * exactly the bug she hit. Now the top detected language wins, full stop. The
   * one exception is a very short clip Sarvam is unsure about, where it keeps
   * the language it was last confident about instead of flip-flopping mid-set.
   */
  function adoptDetectedLanguage(code: string | undefined, confidence: number | null): Lang {
    if (!autoLangRef.current) return langRef.current;
    const detected = langFromCode(code);
    if (!detected) return langRef.current;

    const sure = confidence === null || confidence >= 0.4;
    const chosen = sure ? detected : confidentLangRef.current ?? detected;
    if (sure) confidentLangRef.current = detected;
    if (chosen !== langRef.current) setLang(chosen);
    return chosen;
  }

  function setTheme(next: ThemeChoice) {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      /* storage blocked */
    }
  }

  function setDifficulty(next: Difficulty) {
    setDifficultyState(next);
    try {
      window.localStorage.setItem(DIFF_KEY, next);
    } catch {
      /* storage blocked */
    }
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

  /**
   * A turn is in flight. A function, not an inline comparison: TypeScript narrows
   * micRef.current across the body of an async handler and then refuses the
   * second check.
   */
  function micBusy(): boolean {
    return micRef.current === "speaking" || micRef.current === "thinking" || micRef.current === "preparing";
  }

  /* ---------- voice out ---------- */

  async function say(spoken: string, lang?: Lang) {
    if (!spoken) return;
    changeMic("speaking");
    try {
      await speak(spoken, lang ?? langRef.current);
    } catch {
      if (mountedRef.current) setError("Voice unavailable. Check the Sarvam key and your connection.");
    } finally {
      if (mountedRef.current) changeMic("idle");
    }
  }

  /**
   * The hello. It is the one line that plays without her asking, so it never
   * raises an error banner: if the browser blocks autoplay or the key is
   * missing, it just stays quiet until the first tap.
   */
  async function greet(tries = 0): Promise<void> {
    if (!profileName) return;
    const l = line(langRef.current, "greeting", { name: profileName }, { name: profileName });
    try {
      await unlockAudio();
      await speak(l.ta, langRef.current);
    } catch {
      if (tries > 0) return;
      const retry = () => {
        window.removeEventListener("pointerdown", retry);
        void greet(tries + 1);
      };
      window.addEventListener("pointerdown", retry, { once: true });
    }
  }

  useEffect(() => {
    if (!profileName || !keyConfigured || greetedRef.current) return;
    greetedRef.current = true;
    void greet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileName, keyConfigured]);

  function saveName(next: string) {
    const clean = next.trim().slice(0, 24);
    saveDisplayName(clean);
    setProfileName(clean);
    greetedRef.current = false;
    go("workouts");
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
    setEarned(pointsForSession(finalState.log.length, finalState.difficulty ?? difficulty));
    setHistory(saveSession(finalState));
    // The browser copy is the fallback; this is the one a judge can open later.
    void saveSessionRemote(finalState, newSessionId(), langRef.current);
    go("done");
  }

  /* ---------- the coaching turn ---------- */

  async function handleSaid(text: string, turnLang?: Lang) {
    const current = stateRef.current;
    if (!current) return;
    const askedIn = turnLang ?? langRef.current;

    setHeard(text);
    setError(null);
    changeMic("thinking");

    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: current,
          said: text,
          history: turnsRef.current,
          lang: askedIn,
          timerLeft,
          restLeft,
        }),
      });
      const data = (await res.json()) as CoachResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "The coach did not answer");

      setSession(data.state);
      setCoach({ en: data.turn.reply_en, ta: data.turn.reply_spoken });
      turnsRef.current = [...turnsRef.current, { said: text, reply: data.turn.reply_en }].slice(-8);

      if (data.timer === "pause") pauseSetTimer();
      if (data.timer === "resume") resumeSetTimer();

      // "start" during a rest ends the rest now and begins the next set.
      if (restLeft > 0 && (data.turn.intent === "resume" || data.turn.intent === "log_set")) {
        if (restTimerRef.current) window.clearInterval(restTimerRef.current);
        restTimerRef.current = null;
        setRestTotal(0);
        setRestLeft(0);
        beginSet();
      }

      // Speak with the language the reply was actually written in, not the one
      // the screen hoped for.
      const spokenIn = data.lang_used ?? askedIn;
      setReplyLang(spokenIn);
      if (spokenIn !== langRef.current) setLang(spokenIn);
      await say(data.turn.reply_spoken, spokenIn);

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

  /** The camera counts; the coach says the number, in her language. */
  function onCameraReps(count: number) {
    const s = stateRef.current;
    if (!s) return;
    const block = s.plan.blocks[s.block];
    if (!block) return;
    const key = `${s.block}-${s.set}`;
    const target = Number(block.reps.match(/\d+/)?.[0] ?? 10);

    // Counting aloud, one short number. Cached by the player after the first.
    if (count > 0 && count <= 30 && micRef.current !== "speaking") void say(String(count));

    // The camera feeds the same log path the voice uses, once per set.
    if (count >= target && cameraLoggedRef.current !== key) {
      cameraLoggedRef.current = key;
      void handleSaid(`${count} reps, done`);
    }
  }

  function onCameraFault(kind: "partial" | "rushing" | "uneven") {
    if (micRef.current === "thinking" || micRef.current === "preparing") return;
    const key = kind === "partial" ? "partialRep" : kind === "rushing" ? "rushing" : "uneven";
    const l = line(langRef.current, key);
    setCoach(l);
    void say(l.ta);
  }

  function onCameraUnavailable(reason: string) {
    // Keep the panel mounted so the reason and the retry button stay on screen;
    // the red bar carries the same words for anyone who scrolled past it.
    setError(`Camera form check off: ${reason}. The voice coach keeps working.`);
  }

  function onCameraVoiceOnly() {
    setMode("voice");
    setError(null);
    void startListening();
  }

  /* ---------- listening ---------- */

  async function handleClip(clip: Clip): Promise<void> {
    // Never transcribe our own voice coming back through the speaker, and never
    // start a second turn while one is in flight.
    if (clipBusyRef.current) return;
    if (micBusy()) return;

    if (!clip.blob || clip.blob.size < 600 || !clip.hadSpeech) {
      changeMic("listening");
      setHeard("");
      if (clip.hadSpeech && clip.ms > 300) {
        setError("Didn't catch that. Say it a little closer to the phone.");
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
        detected_lang?: Lang | null;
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

      const turnLang = adoptDetectedLanguage(
        data.detected_lang ?? data.language_code,
        data.language_probability ?? null,
      );
      setHeardLang(turnLang);

      const text = (data.transcript || "").trim();
      if (!text) {
        changeMic("listening");
        setError("It heard sound but no words. Try again, a little louder.");
        return;
      }
      await handleSaid(text, turnLang);
    } catch (err) {
      if (!mountedRef.current) return;
      changeMic("listening");
      setError(err instanceof Error ? err.message : "Couldn't hear that.");
    } finally {
      clipBusyRef.current = false;
      if (mountedRef.current && !micBusy()) changeMic("listening");
    }
  }

  /** Opens the mic once for the session. After that it listens on its own. */
  async function startListening(opts: { quiet?: boolean } = {}): Promise<void> {
    const current = stateRef.current;
    if (!current || current.phase === "done") return;
    if (!AlwaysListener.supported()) {
      setError("This browser can't use the mic. Open it in Chrome.");
      changeMic("idle");
      return;
    }

    if (!listenRef.current) {
      const listener = new AlwaysListener();
      listener.onLevel = (info) => {
        // 60 updates a second would re-render the whole screen for a meter.
        const now = performance.now();
        if (now - meterAtRef.current < 66) return;
        meterAtRef.current = now;
        setMeter(info);
      };
      listener.onState = (next, reason) => {
        if (!mountedRef.current) return;
        if (next === "paused") {
          setMicPaused(true);
          changeMic("idle");
          setError(
            reason === "needs-tap"
              ? "The phone paused the mic. Tap the mic to start listening again."
              : "The phone paused the mic while the screen was off. Tap the mic to resume.",
          );
        } else if (next === "listening") {
          setMicPaused(false);
          if (!micBusy()) changeMic("listening");
        } else if (next === "idle") {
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
      if (!opts.quiet && !micBusy()) changeMic("listening");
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
        body: JSON.stringify({ goal, history, lang: langRef.current, difficulty }),
      });
      const data = (await res.json()) as { plan?: SessionPlan; error?: string };
      if (!res.ok || !data.plan) throw new Error(data.error || "Could not build the plan");
      setPlan(data.plan);
      go("builtPlan");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not build the plan.");
    } finally {
      setBuilding(false);
    }
  }

  async function startSession(chosen: CoachMode) {
    if (!plan) return;
    const initial: SessionState = {
      plan,
      difficulty,
      block: 0,
      set: 1,
      phase: "ready",
      log: [],
      swaps: [],
      startedAt: new Date().toISOString(),
    };
    setMode(chosen);
    turnsRef.current = [];
    setSession(initial);
    setCoach(null);
    setHeard("");
    setHeardLang(null);
    setReplyLang(null);
    setError(null);
    setRestLeft(0);
    setRestTotal(0);
    setTimerTotal(0);
    setTimerLeft(0);
    setTimerRunning(false);
    cameraLoggedRef.current = "";
    go("session");

    // Both of these have to start inside the tap: iOS only shows the mic prompt
    // and only allows sound from a real gesture, and a permission dialog that
    // appears mid-set is a dialog that eats her "ready".
    void unlockAudio();
    const opening = startListening({ quiet: true });

    const first = plan.blocks[0];
    const ex = getExercise(first.exerciseId);
    const intro = line(
      langRef.current,
      "intro",
      { title: plan.title_spoken, ex: ex ? nameIn(ex, langRef.current) : "", sets: first.sets, reps: first.reps },
      { title: plan.title_en, ex: ex ? nameEn(ex) : "", sets: first.sets, reps: first.reps },
    );
    setCoach(intro);
    await opening.catch(() => undefined);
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
      const spokenIn = data.lang_used ?? langRef.current;
      setReplyLang(spokenIn);
      await say(data.turn.reply_spoken, spokenIn);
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
    go("history");
  }

  /** Start a day straight from the week, without a model call. */
  function startDay(day: WeekDay) {
    setPlan(planFromWeek(day, difficulty, focus));
    go("mode");
  }

  function onNewSession() {
    go("workouts", () => {
      setPlan(null);
      setSession(null);
      setFinished(null);
      setCoach(null);
      setHeard("");
      setError(null);
      setTimerTotal(0);
      setTimerLeft(0);
      setTimerRunning(false);
      setMode("voice");
      cameraLoggedRef.current = "";
    });
  }

  const localGames: GameInput[] = history.map((h) => ({
    date: localDay(h.date),
    sets: h.totalSets,
    reps: h.totalReps,
    difficulty: h.difficulty ?? DEFAULT_DIFFICULTY,
  }));
  const gameStats = statsFrom(remoteGames ?? localGames);

  /* ---------- render ---------- */

  return (
    <main
      className="app"
      data-mic={mic}
      data-screen={screen}
      data-lang={lang}
      data-mode={mode}
      data-full={isTab(screen) ? "false" : "true"}
    >
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <Logo size={24} />
            Udan
          </span>
        </div>
        <div className="topbar-right">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme(dark ? "light" : "dark")}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.7" />
                <path
                  d="M12 2.6v2.2M12 19.2v2.2M4.2 12H2M22 12h-2.2M6.4 6.4 4.8 4.8M19.2 19.2l-1.6-1.6M17.6 6.4l1.6-1.6M4.8 19.2l1.6-1.6"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M20 14.4A8.2 8.2 0 0 1 9.6 4a8.4 8.4 0 1 0 10.4 10.4Z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
          {screen !== "name" && (
            <button type="button" className="profile-chip" onClick={() => go("profile")}>
              {profileName || "Add name"}
            </button>
          )}
        </div>
      </header>

      <div className={`screen ${view.phase}`} data-dir={view.dir} key={screen}>
        {screen === "name" && (
          <NameGate initial={profileName} onSave={saveName} onSkip={() => go("workouts")} />
        )}

        {screen === "workouts" && (
          <WorkoutsTab
            name={profileName}
            goal={goal}
            setGoal={setGoal}
            focus={focus}
            setFocus={setFocus}
            onBuild={() => void build()}
            building={building}
            stats={gameStats}
            history={history}
            onOpenHistory={() => openHistory("setup")}
            onOpenPlan={() => go("plan")}
            error={error}
            onError={setError}
            keyConfigured={keyConfigured}
          />
        )}

        {screen === "plan" && (
          <PlanTab difficulty={difficulty} focus={focus} onStartDay={startDay} />
        )}

        {screen === "progress" && <ProgressTab history={history} />}

        {screen === "profile" && (
          <ProfileTab
            name={profileName}
            onEditName={() => go("name")}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            theme={theme}
            setTheme={setTheme}
            lang={lang}
            setLang={setLang}
            langAuto={langAuto}
            setLangAuto={setLangAuto}
            stats={gameStats}
            onOpenHistory={() => openHistory("setup")}
          />
        )}

        {screen === "builtPlan" && plan && (
          <PlanScreen
            plan={plan}
            onStart={() => go("mode")}
            onAgain={() => void build()}
            building={building}
          />
        )}

        {screen === "mode" && plan && (
          <ModePicker
            plan={plan}
            name={profileName}
            onPick={(m) => void startSession(m)}
            onBack={() => go(plan.id.startsWith("week_") ? "plan" : "builtPlan")}
          />
        )}

        {screen === "session" && state && (
          <SessionScreen
            state={state}
            coach={coach}
            heard={heard}
            heardLang={heardLang}
            replyLang={replyLang}
            mic={mic}
            meter={meter}
            restLeft={restLeft}
            restTotal={restTotal}
            timerLeft={timerLeft}
            timerTotal={timerTotal}
            timerRunning={timerRunning}
            auto={auto}
            error={error}
            name={profileName}
            mode={mode}
            onMic={onMic}
            onRepeat={onRepeat}
            onSkip={() => void quickAction("skip")}
            onFinish={() => void quickAction("finish")}
            onSay={(text) => void handleSaid(text)}
            onToggleAuto={onToggleAuto}
            onTimerToggle={onTimerToggle}
            micPaused={micPaused}
            camera={
              state.plan.blocks[state.block] && getExercise(state.plan.blocks[state.block].exerciseId) ? (
                <CameraMode
                  key={`${state.block}-${state.set}`}
                  pattern={getExercise(state.plan.blocks[state.block].exerciseId)!.pattern}
                  targetReps={Number(state.plan.blocks[state.block].reps.match(/\d+/)?.[0] ?? 10)}
                  onRep={onCameraReps}
                  onFault={onCameraFault}
                  onUnavailable={onCameraUnavailable}
                  onVoiceOnly={onCameraVoiceOnly}
                  simulate={simulate}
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
            name={profileName}
            onNew={onNewSession}
            onHistory={() => openHistory("done")}
          />
        )}

        {screen === "history" && (
          <HistoryScreen onBack={() => go(historyFrom === "done" && finished ? "done" : "workouts")} />
        )}
      </div>

      {isTab(screen) && <TabBar value={screen} onChange={(t) => go(t)} />}
    </main>
  );
}
