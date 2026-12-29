"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DoneScreen from "./DoneScreen";
import HistoryScreen from "./HistoryScreen";
import Logo from "./Logo";
import { type Muscle } from "@/lib/muscles";
import { planFromWeek, type WeekDay } from "@/lib/week";
import { type MicState } from "./MicButton";
import LoginScreen from "./LoginScreen";
import PlanScreen from "./PlanScreen";
import SessionScreen from "./SessionScreen";
import WorkoutsTab from "./WorkoutsTab";
import PlanTab from "./PlanTab";
import ProgressTab from "./ProgressTab";
import ProfileTab, { type ThemeChoice } from "./ProfileTab";
import OwnerView from "./OwnerView";
import DietTab from "./DietTab";
import ReminderPopup from "./ReminderPopup";
import { buildWeek } from "@/lib/week";
import { missedSessions, rebalanceDay } from "@/lib/missed";
import TabBar, { type Tab } from "./TabBar";
import { getExercise, nameEn, nameIn } from "@/lib/exercises";
import { DEFAULT_LANG, langFromCode, type Lang } from "@/lib/lang";
import { lockLanguage } from "@/lib/langLock";
import { DAYPART, MOTIVATION, dayPartAt, line, motivationLine, type Line } from "@/lib/lines";
import { answerDiet, answerPlan, answerProfile, answerProgress, trainingTypeForFocus } from "@/lib/tabVoice";
import { ack, prefetch, speak, stopSpeaking, unlockAudio } from "@/lib/player";
import { extensionForMime } from "@/lib/recorder";
import { AlwaysListener, type Clip, type MeterInfo } from "@/lib/listener";
import { newSessionId, loadRemoteHistory, saveSessionRemote } from "@/lib/historyApi";
import {
  adoptLegacyHistory,
  adoptLegacyProfile,
  loadDietPrefs,
  loadDietStyle,
  loadDifficulty,
  loadHistory,
  loadLang,
  loadWeight,
  saveDietPrefs,
  saveDietStyle,
  saveDifficulty,
  saveLang,
  saveSession,
  saveWeight,
} from "@/lib/storage";
import type { DietStyle } from "@/lib/diet";
import {
  askNotify,
  loadReminderOn,
  loadSnooze,
  notifyState,
  saveReminderOn,
  showNotification,
  snoozeFor,
  type NotifyState,
} from "@/lib/remind";
import {
  dismissNudge,
  emptyToday,
  loadToday,
  markDone,
  markSets,
  markStarted,
  nudgeDue,
  todayPlan,
  totalSets,
  type TodayState,
} from "@/lib/today";
import { displayName, saveDisplayName } from "@/lib/device";
import { clearOwnerPasscode } from "@/lib/owner";
import { DEFAULT_DIFFICULTY, type Difficulty } from "@/lib/difficulty";
import { localDay, pointsForSession, statsFrom, type GameInput } from "@/lib/gamify";
import { toWav16kMono } from "@/lib/wav";
import type { CoachResponse, HistoryEntry, SessionPlan, SessionState } from "@/lib/types";

type Screen = Tab | "name" | "builtPlan" | "session" | "done" | "history" | "owner";

const TABS: Tab[] = ["workouts", "plan", "diet", "progress", "profile"];
const isTab = (s: Screen): s is Tab => (TABS as string[]).includes(s);

/** Forward slides one way, back the other. The numbers are the order of the flow. */
const ORDER: Record<Screen, number> = {
  name: 0,
  workouts: 1,
  plan: 2,
  diet: 3,
  progress: 4,
  profile: 5,
  builtPlan: 6,
  session: 7,
  done: 8,
  history: 9,
  owner: 10,
};

/* Appearance stays with the device, not the name: it is the phone's setting. */
const THEME_KEY = "udan.theme.v1";


const AUTO_KEY = "udan.lang.auto.v1";
const EXIT_MS = 0;

const QUIET_METER: MeterInfo = { level: 0, threshold: 0.08, hearing: false, live: false, silent: false };

/** How long a set should take, from its target: holds use the seconds, reps get 4s each. */
function durationForReps(reps: string, unit?: "reps" | "sec"): number {
  if (unit === "sec") {
    const n = reps.match(/\d+/);
    return n ? Math.max(10, Math.min(120, Number(n[0]))) : 30;
  }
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
  /** Her weight in kg from the profile step, or null if she skipped it. */
  const [weightKg, setWeightKg] = useState<number | null>(null);
  const [today, setToday] = useState<TodayState>(emptyToday);
  /** Minutes tick so the evening nudge can appear without a reload. */
  const [clockTick, setClockTick] = useState(0);
  const [difficulty, setDifficultyState] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const [theme, setThemeState] = useState<ThemeChoice>("system");
  const [systemDark, setSystemDark] = useState(false);
  const [focus, setFocus] = useState<Muscle[]>([]);
  const [keyConfigured, setKeyConfigured] = useState(true);
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);
  const [goal, setGoal] = useState("");
  const [building, setBuilding] = useState(false);
  const [plan, setPlan] = useState<SessionPlan | null>(null);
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
  const [dietPrefs, setDietPrefs] = useState<string[]>([]);
  /** Vegetarian or not: the choice the Diet tab builds its day around. */
  const [dietStyle, setDietStyleState] = useState<DietStyle>("non-vegetarian");
  /** The evening reminder, and whether this run of the app has put it away. */
  const [reminderOn, setReminderOnState] = useState(true);
  const [reminderHidden, setReminderHidden] = useState(false);
  const [snoozeAt, setSnoozeAt] = useState(0);
  const [notifyAllowed, setNotifyAllowed] = useState<NotifyState>("unsupported");
  /** The microphone only opens on her one tap, so this gates the session body. */
  const [started, setStarted] = useState(false);

  const screen = view.screen;
  /**
   * The screens this run of the app has shown, oldest first. It is what the
   * phone's back button walks: the browser entry the user came from and the
   * screen we drew for it stay in step, one push per move.
   */
  const navStackRef = useRef<Screen[]>(["workouts"]);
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
  const mountedRef = useRef(true);
  /** The language this session is locked to, or null while it is still open. */
  const sessionLangRef = useRef<Lang | null>(null);
  const meterAtRef = useRef(0);
  // The mic listener is created once per session, so anything it calls is a
  // closure from that first render. These refs carry the live timer values into
  // it: without them "ready" read a timer that was still 0 and armed a paused
  // clock instead of starting it.
  const timerLeftRef = useRef(0);
  const timerTotalRef = useRef(0);
  const restLeftRef = useRef(0);
  const timerRunningRef = useRef(false);
  const clipHandlerRef = useRef<(clip: Clip) => void>(() => undefined);
  /** How many times the mic has been brought back without asking her. */
  const recoverRef = useRef(0);
  /** The screen wake lock, so the phone cannot sleep mid-set. */
  const wakeRef = useRef<WakeSentinel | null>(null);

  useEffect(() => {
    timerLeftRef.current = timerLeft;
    timerTotalRef.current = timerTotal;
    restLeftRef.current = restLeft;
    timerRunningRef.current = timerRunning;
  });

  /* ---------- boot ---------- */

  useEffect(() => {
    mountedRef.current = true;
    try {
    } catch {
      /* no url */
    }
    // The name first: everything personal below is keyed by it. Settings this
    // browser saved before they were per-name are handed to the name using it
    // now, once, and the device-wide copies are removed.
    const saved = displayName();
    if (saved) adoptLegacyProfile();

    setHistory(loadHistory());
    const prefsNow = loadDietPrefs();
    setDietPrefs(prefsNow);
    // The diet choice is new: an older saved "vegetarian" preference is
    // promoted to it once, so nobody's day changes under them.
    const storedStyle = loadDietStyle();
    const styleNow: DietStyle =
      storedStyle ??
      (prefsNow.some((p) => /veg/i.test(p) && !/non/i.test(p)) ? "vegetarian" : "non-vegetarian");
    setDietStyleState(styleNow);
    if (!storedStyle) saveDietStyle(styleNow);
    setDifficultyState(loadDifficulty() ?? DEFAULT_DIFFICULTY);
    // A name that has never picked a voice gets the app's own language, not the
    // one the person before them chose.
    const savedLang = loadLang() ?? DEFAULT_LANG;
    setLangState(savedLang);
    langRef.current = savedLang;
    setReminderOnState(loadReminderOn());
    setSnoozeAt(loadSnooze());
    setNotifyAllowed(notifyState());
    if (saved) setProfileName(saved);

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
      const autoStored = window.localStorage.getItem(AUTO_KEY);
      if (autoStored === "off") {
        setLangAutoState(false);
        autoLangRef.current = false;
      }
    } catch {
      /* storage blocked */
    }

    // No name yet: that is the first screen, not a modal on top of the app.
    if (!saved) {
      navStackRef.current = ["name"];
      setView({ screen: "name", dir: "fwd", phase: "in" });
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

    const onVisible = () => {
      if (document.visibilityState === "visible" && stateRef.current) void keepAwake();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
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
    // One browser entry per move, so the phone's back button has something of
    // ours to walk. Without it, back closes the app on the first press.
    navStackRef.current.push(next);
    try {
      window.history.pushState({ udan: true, screen: next }, "");
    } catch {
      /* history blocked: the in-app stack still works */
    }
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

  /**
   * The phone's back button goes to the page before this one, inside the app.
   *
   * Every move already pushed one browser entry, so back is aimed at the screen
   * she came from; this just draws it. When the stack has nothing behind it the
   * app is at its own front door, and the press is left to the browser: leaving
   * is only right when there is nowhere left to go.
   *
   * A session is the exception. Mid-set the mic is open and the timers are
   * running, so a stray press is put back where it was instead of pulling the
   * floor out from under the set. The Stop button is the way out of a session.
   */
  useEffect(() => {
    const onPop = () => {
      const cur = viewRef.current.screen;
      if (cur === "session") {
        // Put the entry back: nothing about a running session should move.
        try {
          window.history.pushState({ udan: true, screen: cur }, "");
        } catch {
          /* history blocked */
        }
        return;
      }
      const stack = navStackRef.current;
      if (stack.length <= 1) return; // the app's own front door: let the browser go
      stack.pop();
      const prev = stack[stack.length - 1];
      // A session that has already finished must not be walked back into.
      const target: Screen = !prev || prev === "session" ? "workouts" : prev;
      if (navTimer.current) window.clearTimeout(navTimer.current);
      afterNav.current = null;
      setView({ screen: target, dir: "back", phase: "in" });
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // A new day is a fresh reminder, even if yesterday ended with "not today".
  useEffect(() => {
    setReminderHidden(false);
  }, [today.date]);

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
  /**
   * The language a session runs in, decided once and then held.
   *
   * Picking a language in Profile pins it from the first clip. With Auto detect
   * the first real sentence decides it, and after that nothing moves it: a
   * single word misheard as English must not turn a Tamil session into English.
   * The change here does not touch her saved choice, so the next session starts
   * from what she picked.
   */
  function sessionLanguage(code: string | undefined, confidence: number | null, words: number): Lang {
    const decision = lockLanguage({
      locked: sessionLangRef.current,
      auto: autoLangRef.current,
      picked: langRef.current,
      detected: langFromCode(code),
      confidence,
      words,
    });
    sessionLangRef.current = decision.locked;
    if (decision.decided && decision.lang !== langRef.current) {
      langRef.current = decision.lang;
      setLangState(decision.lang);
    }
    return decision.lang;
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
    saveDifficulty(next);
    // A plan built at the old level must not survive the change: its sets, reps
    // and rest were all chosen for the level it was built at.
    setPlan(null);
    if (viewRef.current.screen === "builtPlan" || viewRef.current.screen === "session") {
      void listenRef.current?.close();
      listenRef.current = null;
      changeMic("idle");
      setStarted(false);
      setSession(null);
      go("workouts");
    }
  }

  function setLang(next: Lang) {
    langRef.current = next;
    setLangState(next);
    saveLang(next);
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

  /* ---------- staying awake ---------- */

  /**
   * A phone that sleeps suspends the audio context, and a suspended context is
   * the "tap to restart the mic" state. Hold the screen on for the session and
   * take the lock back whenever the page comes forward again.
   */
  async function keepAwake(): Promise<void> {
    if (typeof navigator === "undefined") return;
    const wl = (navigator as unknown as { wakeLock?: WakeLockLike }).wakeLock;
    if (!wl) return;
    if (wakeRef.current) return;
    try {
      const sentinel = await wl.request("screen");
      wakeRef.current = sentinel;
      sentinel.addEventListener?.("release", () => {
        if (wakeRef.current === sentinel) wakeRef.current = null;
      });
    } catch {
      /* not allowed, or not supported: the session still works, it just dims */
    }
  }

  function releaseAwake(): void {
    const held = wakeRef.current;
    wakeRef.current = null;
    void held?.release?.().catch(() => undefined);
  }

  /* ---------- voice out ---------- */

  async function say(spoken: string, lang?: Lang) {
    if (!spoken) return;
    // Half duplex: the gate is shut while the coach is talking, so the mic can
    // never transcribe the speaker it is listening to. It reopens the moment
    // the audio ends, without touching the stream.
    listenRef.current?.setMuted(true);
    changeMic("speaking");
    try {
      await speak(spoken, lang ?? langRef.current);
    } catch {
      if (mountedRef.current) setError("Voice unavailable. Check the Sarvam key and your connection.");
    } finally {
      listenRef.current?.setMuted(false);
      if (mountedRef.current) changeMic("idle");
    }
  }

  /** The username is the way in and the key to this browser's history. */
  function saveName(next: string, kg: number | null = null, level: Difficulty = DEFAULT_DIFFICULTY) {
    const clean = next.trim().slice(0, 24);
    saveDisplayName(clean);
    adoptLegacyHistory();
    adoptLegacyProfile();
    // The weight is written after the name, because it is stored under it, and
    // only when she gave one: a blank box on a name that already has a weight
    // must not wipe it.
    if (kg !== null) saveWeight(kg);
    setProfileName(clean);
    setWeightKg(loadWeight());
    // The level she picked on the way in is the level the first plan is built
    // at, and the one Profile shows from here on.
    setDifficulty(level);
    go("workouts");
    // Signing in is the front door: nothing inside the app is behind it.
    navStackRef.current = ["workouts"];
  }

  /**
   * Log out: forget the name on this phone and go back to the name screen.
   *
   * What it clears: the name, the owner passcode for this tab, and everything
   * the running app holds in memory (a session in progress, a built plan, the
   * day's marker). What it keeps: this name's saved history, measurements and
   * food preferences, which are stored under the name itself, and the device
   * token, so signing back in with the same name finds the same sessions on the
   * server. Nothing is deleted.
   */
  function logOut() {
    void listenRef.current?.close();
    listenRef.current = null;
    stopSpeaking();
    if (setTimerRef.current) window.clearInterval(setTimerRef.current);
    if (restTimerRef.current) window.clearInterval(restTimerRef.current);
    setTimerRef.current = null;
    restTimerRef.current = null;
    clearOwnerPasscode();
    saveDisplayName("");
    setProfileName("");
    setWeightKg(null);
    setHistory([]);
    setToday(emptyToday());
    setSession(null);
    setPlan(null);
    setFinished(null);
    setCoach(null);
    setHeard("");
    setError(null);
    setGoal("");
    setFocus([]);
    setStarted(false);
    setTimerRunning(false);
    setRestLeft(0);
    setRestTotal(0);
    setTimerTotal(0);
    setTimerLeft(0);
    go("name");
    navStackRef.current = ["name"];
  }

  /* ---------- today ---------- */

  /**
   * Everything personal is read again when the name changes.
   *
   * This is the line between two people on one phone: a new name finds its own
   * day, weight, measurements, level, food choice, voice and reminder, and a
   * name that has never been used finds nothing at all.
   */
  useEffect(() => {
    setToday(loadToday());
    setWeightKg(loadWeight());
    const prefsNow = loadDietPrefs();
    setDietPrefs(prefsNow);
    const storedStyle = loadDietStyle();
    setDietStyleState(
      storedStyle ??
        (prefsNow.some((p) => /veg/i.test(p) && !/non/i.test(p)) ? "vegetarian" : "non-vegetarian"),
    );
    setDifficultyState(loadDifficulty() ?? DEFAULT_DIFFICULTY);
    const storedLang = loadLang() ?? DEFAULT_LANG;
    langRef.current = storedLang;
    setLangState(storedLang);
    setReminderOnState(loadReminderOn());
    setSnoozeAt(loadSnooze());
    setHistory(loadHistory());
  }, [profileName]);

  useEffect(() => {
    const id = window.setInterval(() => setClockTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const loggedSets = state?.log.length ?? 0;
  useEffect(() => {
    if (loggedSets > 0) setToday((t) => markSets(t, loggedSets));
  }, [loggedSets]);

  /* ---------- set timer ---------- */

  function clearSetTimer() {
    if (setTimerRef.current) window.clearInterval(setTimerRef.current);
    setTimerRef.current = null;
  }

  function tickSetTimer() {
    clearSetTimer();
    setTimerRef.current = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((setEndRef.current - Date.now()) / 1000));
      timerLeftRef.current = left;
      if (!mountedRef.current) return;
      setTimerLeft(left);
      if (left <= 0) {
        clearSetTimer();
        setTimerRunning(false);
        timerRunningRef.current = false;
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
    const secs = durationForReps(block?.reps ?? "10", block?.unit);
    clearSetTimer();
    setTimerTotal(secs);
    setTimerLeft(secs);
    setTimerRunning(false);
    timerTotalRef.current = secs;
    timerLeftRef.current = secs;
    timerRunningRef.current = false;
  }

  function setEndRefNow(secs: number) {
    setEndRef.current = Date.now() + secs * 1000;
  }

  function pauseSetTimer() {
    const left = Math.max(0, Math.ceil((setEndRef.current - Date.now()) / 1000));
    clearSetTimer();
    setTimerRunning(false);
    setTimerLeft(left);
    timerRunningRef.current = false;
    timerLeftRef.current = left;
  }

  function resumeSetTimer() {
    // Already running: a second "ready" is a no-op, not a restart. Saying it
    // twice used to put the clock back to full and burn the set.
    if (timerRunningRef.current) return;
    const left = timerLeftRef.current > 0 ? timerLeftRef.current : timerTotalRef.current;
    if (left <= 0) {
      beginSet();
      return;
    }
    setEndRefNow(left);
    setTimerRunning(true);
    setTimerLeft(left);
    timerRunningRef.current = true;
    timerLeftRef.current = left;
    tickSetTimer();
  }

  function onTimerToggle() {
    if (timerTotalRef.current === 0) {
      beginSet();
      return;
    }
    if (timerRunningRef.current) pauseSetTimer();
    else resumeSetTimer();
  }

  /* ---------- rest timer ---------- */

  function startRest(sec: number, next: Line | null) {
    clearSetTimer();
    setTimerRunning(false);
    setRestTotal(sec);
    setRestLeft(sec);
    restLeftRef.current = sec;
    if (restTimerRef.current) window.clearInterval(restTimerRef.current);
    const end = Date.now() + sec * 1000;

    restTimerRef.current = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      restLeftRef.current = left;
      if (!mountedRef.current) return;
      setRestLeft(left);
      if (left <= 0) {
        if (restTimerRef.current) window.clearInterval(restTimerRef.current);
        restTimerRef.current = null;
        restLeftRef.current = 0;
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
    sessionLangRef.current = null;
    if (restTimerRef.current) window.clearInterval(restTimerRef.current);
    restTimerRef.current = null;
    clearSetTimer();
    setRestLeft(0);
    setRestTotal(0);
    restLeftRef.current = 0;
    setTimerRunning(false);
    timerRunningRef.current = false;
    void listenRef.current?.close();
    releaseAwake();
    changeMic("idle");
    setFinished(finalState);
    setEarned(pointsForSession(finalState.log.length, finalState.difficulty ?? difficulty));
    setHistory(saveSession(finalState));
    setToday((t) => markDone(t, finalState.log.length));
    // The browser copy is the fallback; this is the one a judge can open later.
    void saveSessionRemote(finalState, newSessionId(), langRef.current);
    go("done");
  }

  /**
   * Stop, mid-session. The mic closes, the coach stops talking, the timers and
   * the wake lock go, and the screen returns to Workouts.
   *
   * A session stopped here is not saved: no history entry, no points, no day
   * marked done. The sets she already logged still count toward today's strip,
   * because she did them. Nothing on the server is written.
   */
  function stopSession() {
    if (restTimerRef.current) window.clearInterval(restTimerRef.current);
    restTimerRef.current = null;
    clearSetTimer();
    restLeftRef.current = 0;
    setRestLeft(0);
    setRestTotal(0);
    setTimerRunning(false);
    timerRunningRef.current = false;
    setTimerTotal(0);
    setTimerLeft(0);
    void listenRef.current?.close();
    listenRef.current = null;
    stopSpeaking();
    releaseAwake();
    changeMic("idle");
    sessionLangRef.current = null;
    setSession(null);
    setStarted(false);
    setCoach(null);
    setHeard("");
    setError(null);
    setPlan(null);
    go("workouts");
  }

  /* ---------- motivating a running set ---------- */

  /**
   * Someone in the room, not a monologue: one short clause every 20 to 25
   * seconds while the clock runs, never the same line twice running, and it
   * keeps quiet the moment the coach is already speaking or listening to her.
   */
  useEffect(() => {
    if (!started || !timerRunning || restLeft > 0 || screen !== "session") return;
    let stop = false;
    let last = "";
    let handle = 0;

    const tick = () => {
      if (stop) return;
      const busy = micRef.current === "speaking" || micRef.current === "thinking" || micRef.current === "preparing";
      if (!busy) {
        const lang = langRef.current;
        const next = motivationLine(lang, last);
        last = next;
        void say(next);
        // Get the following one ready while she finishes this rep.
        prefetch(motivationLine(lang, next), lang);
      }
      handle = window.setTimeout(tick, 20_000 + Math.random() * 5_000);
    };

    handle = window.setTimeout(tick, 9_000 + Math.random() * 3_000);
    return () => {
      stop = true;
      window.clearTimeout(handle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, timerRunning, restLeft > 0, screen]);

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
          timerLeft: timerLeftRef.current,
          restLeft: restLeftRef.current,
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
      if (restLeftRef.current > 0 && (data.turn.intent === "resume" || data.turn.intent === "log_set")) {
        if (restTimerRef.current) window.clearInterval(restTimerRef.current);
        restTimerRef.current = null;
        restLeftRef.current = 0;
        setRestTotal(0);
        setRestLeft(0);
        beginSet();
      }

      // The session language is the only voice this session uses. If the model
      // wrote the reply in another language, the coach already swapped in the
      // line from the table in this one.
      const spokenIn = langRef.current;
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
      if (autoRef.current) void startListening();
    } catch (err) {
      if (!mountedRef.current) return;
      changeMic("idle");
      setError(err instanceof Error ? err.message : "Something went wrong. Say it again.");
    }
  }

  /* ---------- listening ---------- */

  useEffect(() => {
    clipHandlerRef.current = (clip) => void handleClip(clip);
  });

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
    // She stopped talking; answer with a tick immediately, so the turn never
    // opens with silence while the clip uploads.
    ack();
    try {
      changeMic("preparing");
      const converted = await toWav16kMono(clip.blob);

      const form = new FormData();
      form.append("audio", converted.blob, `clip.${extensionForMime(converted.mime)}`);
      // Once the session language is decided the recogniser is pinned to it, so
      // it cannot hand back a different language halfway through. Only a session
      // still open (Auto detect, nothing said yet) lets it detect.
      form.append("lang", sessionLangRef.current ?? (autoLangRef.current ? "auto" : langRef.current));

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

      const heard = (data.transcript || "").trim();
      const turnLang = sessionLanguage(
        data.detected_lang ?? data.language_code,
        data.language_probability ?? null,
        heard.split(/\s+/).filter(Boolean).length,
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
          // Try to bring it back by ourselves first. A tap is the last resort,
          // not the first response to a phone that dimmed its own screen.
          const l = listenRef.current;
          if (l && recoverRef.current < 2) {
            recoverRef.current += 1;
            window.setTimeout(() => void l.resumeIfSuspended(), 300 * recoverRef.current);
            return;
          }
          setMicPaused(true);
          changeMic("idle");
          setError(
            reason === "needs-tap"
              ? "The phone paused the mic. Tap the mic to start listening again."
              : "The phone paused the mic while the screen was off. Tap the mic to resume.",
          );
        } else if (next === "listening") {
          recoverRef.current = 0;
          setMicPaused(false);
          setError(null);
          if (!micBusy()) changeMic("listening");
        } else if (next === "idle") {
          changeMic("idle");
        }
      };
      listener.onClip = (clip) => clipHandlerRef.current(clip);
      listener.onError = (msg) => {
        if (mountedRef.current) setError(msg);
      };
      listener.onBarge = () => {
        if (!mountedRef.current) return;
        // She talked over the coach. Stop talking, and take her turn.
        stopSpeaking();
        listener.setMuted(false);
        if (!micBusy()) changeMic("listening");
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

  /* ---------- diet ---------- */

  const todayIndex = (new Date().getDay() + 6) % 7;
  const todayDay = buildWeek(difficulty, todayIndex, focus)[todayIndex];
  const dietType = trainingTypeForFocus(todayDay?.focus ?? "Rest");
  const dietLabel = todayDay?.focus ?? "Rest day";

  /** Vegetarian or not: the Diet tab rebuilds its day from this. */
  function setDietStyle(next: DietStyle) {
    setDietStyleState(next);
    saveDietStyle(next);
  }

  function addDietPref(pref: string) {
    setDietPrefs((prev) => {
      if (prev.includes(pref)) return prev;
      const next = [...prev, pref].slice(0, 4);
      saveDietPrefs(next);
      return next;
    });
  }

  const dietVoice = (text: string): string =>
    answerDiet(text, { day: null, typeLabel: dietLabel, addPref: addDietPref, setStyle: setDietStyle });

  /* ---------- the reminder ---------- */

  /**
   * The switch in Profile. Turning it on is also the one moment the phone can
   * be asked for notification permission: browsers refuse the prompt unless it
   * comes from a tap.
   */
  function setReminderOn(next: boolean) {
    setReminderOnState(next);
    saveReminderOn(next);
    if (!next) return;
    setReminderHidden(false);
    void askNotify().then((ok) => setNotifyAllowed(ok ? "granted" : notifyState()));
  }

  /* ---------- the microphone on the other tabs ---------- */

  function planVoice(text: string): string {
    return answerPlan(text, {
      difficulty,
      focus,
      todayIndex: (new Date().getDay() + 6) % 7,
      setFocus,
    });
  }

  function progressVoice(text: string): string {
    return answerProgress(text, {
      stats: gameStats,
      lastTitle: history.length ? history[history.length - 1].title_en : null,
    });
  }

  function profileVoice(text: string): string {
    return answerProfile(text, {
      name: profileName,
      difficulty,
      theme,
      lang,
      setDifficulty,
      setTheme,
      setLang,
    });
  }

  /** The line she hears first: her name, the time of day, the session waiting. */
  function greetingLine(forPlan: SessionPlan): Line {
    const part = dayPartAt();
    const vars = { name: profileName, hello: DAYPART.en[part], title: forPlan.title_en };
    // Always English: it is the front door. The turns after it follow what she
    // says, never this line.
    return line("en", "helloSession", vars, vars);
  }

  async function startSession() {
    if (!plan) return;
    // Fetch the greeting now, while she is still reading the plan, so the tap
    // is followed by a voice and not by a spinner.
    prefetch(greetingLine(plan).ta, "en");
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
    turnsRef.current = [];
    sessionLangRef.current = autoLangRef.current ? null : langRef.current;
    setSession(initial);
    setToday((t) => markStarted(t));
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
    setStarted(false);
    go("session");
  }

  /**
   * The one tap in the whole session. Inside the gesture: unlock audio, open
   * the mic, greet her, arm the first set.
   */
  async function beginVoice() {
    const s = stateRef.current;
    if (!s || started) return;
    setStarted(true);
    // Unlock on its own element, so it cannot cut the greeting short.
    void unlockAudio();
    const opening = startListening({ quiet: true });

    void keepAwake();
    recoverRef.current = 0;

    // She gets greeted, by name, before she says anything. The audio was
    // fetched when the session screen opened, so it starts on this tick.
    const intro = greetingLine(s.plan);
    setCoach(intro);
    setReplyLang("en");
    prefetch(intro.ta, "en");
    await say(intro.ta, "en");
    await opening.catch(() => undefined);
    beginSet();
    // The lines a set actually needs are known now, so fetch them while she is
    // still getting under the bar: the first "ready" should not wait on a round
    // trip after the coach has already decided what to say.
    // Only the lines with no blanks in them: a prefetched line that fills in a
    // name or a number would never match the real one, and the call is wasted.
    for (const key of ["resumed", "timeUp", "sessionDone", "finish"] as const) {
      prefetch(line(langRef.current, key).ta, langRef.current);
    }
    for (const l of MOTIVATION[langRef.current] ?? MOTIVATION.en.slice(0, 2)) {
      prefetch(l, langRef.current);
    }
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

  /* Voice is the only input: skip, repeat and finish all arrive as speech. */

  function openHistory(from: "setup" | "done") {
    setHistoryFrom(from);
    go("history");
  }

  /** Start a day straight from the week, without a model call. */
  function startDay(day: WeekDay) {
    setPlan(planFromWeek(day, difficulty, focus));
    go("builtPlan");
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
    });
  }

  const localGames: GameInput[] = history.map((h) => ({
    date: localDay(h.date),
    sets: h.totalSets,
    reps: h.totalReps,
    difficulty: h.difficulty ?? DEFAULT_DIFFICULTY,
  }));
  const gameStats = statsFrom(remoteGames ?? localGames);

  /** What today looks like: the plan row, what is left, and whether to nudge. */
  const todayInfo = useMemo(() => {
    void clockTick; // the evening nudge is time of day, so the minute matters
    // A day that went by without a session is paid back on the next training
    // day, one exercise at a time, instead of being quietly dropped.
    const missed = missedSessions(history, difficulty, focus);
    const rebalance = rebalanceDay(todayPlan(difficulty, focus), missed, difficulty, focus);
    const day = rebalance.day;
    const total = totalSets(day);
    const rest = Boolean(day?.rest);
    const setsDone = today.done
      ? Math.max(today.setsDone, total)
      : Math.min(today.setsDone, total);
    const nudge = nudgeDue(today, rest, new Date()) && total > 0;
    return {
      rest,
      done: today.done,
      title: rest ? "Rest" : day?.focus ?? "",
      total,
      setsDone,
      left: Math.max(0, total - setsDone),
      nudge,
      // The pop-up is the same evening moment as the nudge, but it is hers to
      // switch off, and "later" holds it back for half an hour.
      reminder: reminderOn && !reminderHidden && nudge && Date.now() >= snoozeAt,
      rebalance,
    };
  }, [today, difficulty, focus, clockTick, reminderOn, reminderHidden, snoozeAt, history]);

  /** The reminder card is open over whatever tab she is on. */
  const reminderOpen = todayInfo.reminder && screen !== "name" && screen !== "session";
  const notifiedRef = useRef("");

  /**
   * A pop-up can only reach her while the app is on screen. When the phone has
   * allowed notifications and the app is in the background, the system
   * notification is the half that brings her back to it.
   */
  useEffect(() => {
    if (!reminderOpen) return;
    if (document.visibilityState === "visible") return;
    const day = new Date().toDateString();
    if (notifiedRef.current === day) return;
    notifiedRef.current = day;
    showNotification("Udan", `${todayInfo.left} sets of ${todayInfo.title} are still on today.`);
  }, [reminderOpen, todayInfo.left, todayInfo.title]);

  /* ---------- render ---------- */

  return (
    <main
      className="app"
      data-mic={mic}
      data-screen={screen}
      data-lang={lang}
      data-full={isTab(screen) ? "false" : "true"}
    >
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <Logo size={32} />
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
              {profileName || "Sign in"}
            </button>
          )}
        </div>
      </header>

      <div className={`screen ${view.phase}`} data-dir={view.dir} key={screen}>
        {screen === "name" && (
          <LoginScreen
            initial={profileName}
            initialWeight={weightKg}
            initialLevel={difficulty}
            onEnter={saveName}
          />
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
            today={reminderOpen ? { ...todayInfo, nudge: false } : todayInfo}
            onDismissNudge={() => setToday((t) => dismissNudge(t))}
          />
        )}

        {screen === "plan" && (
          <PlanTab
            difficulty={difficulty}
            focus={focus}
            rebalance={todayInfo.rebalance}
            onStartDay={startDay}
            name={profileName}
            onVoice={planVoice}
            onVoiceError={setError}
          />
        )}

        {screen === "diet" && (
          <DietTab
            name={profileName}
            type={dietType}
            typeLabel={dietLabel}
            difficulty={difficulty}
            style={dietStyle}
            prefs={dietPrefs}
            weightKg={weightKg}
            onSetStyle={setDietStyle}
            onAddPref={addDietPref}
            onEditWeight={() => go("profile")}
            onVoice={dietVoice}
            onVoiceError={setError}
          />
        )}

        {screen === "progress" && (
          <ProgressTab
            history={history}
            name={profileName}
            onVoice={progressVoice}
            onVoiceError={setError}
          />
        )}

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
            onOpenOwner={() => go("owner")}
            onLogOut={logOut}
            weightKg={weightKg}
            onSaveWeight={(kg) => {
              saveWeight(kg);
              setWeightKg(kg);
            }}
            reminderOn={reminderOn}
            setReminderOn={setReminderOn}
            onVoice={profileVoice}
            onVoiceError={setError}
          />
        )}

        {screen === "builtPlan" && plan && (
          <PlanScreen
            plan={plan}
            onStart={() => void startSession()}
            onAgain={() => void build()}
            building={building}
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
            started={started}
            needsTap={started && (micPaused || mic === "idle" || mic === "error")}
            onStart={() => void beginVoice()}
            onRetry={() => void startListening()}
            onStop={stopSession}
            micPaused={micPaused}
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

        {screen === "owner" && <OwnerView onBack={() => go("profile")} />}
      </div>

      <ReminderPopup
        open={reminderOpen}
        name={profileName}
        title={todayInfo.title}
        left={todayInfo.left}
        canEnable={notifyAllowed === "default"}
        onStart={() => {
          setReminderHidden(true);
          go("workouts");
        }}
        onLater={() => {
          setSnoozeAt(snoozeFor(30));
          setReminderHidden(true);
        }}
        onDismiss={() => {
          setToday((t) => dismissNudge(t));
          setReminderHidden(true);
        }}
        onEnable={() =>
          void askNotify().then((ok) => setNotifyAllowed(ok ? "granted" : notifyState()))
        }
      />

      {isTab(screen) && <TabBar value={screen} onChange={(t) => go(t)} />}
    </main>
  );
}

/* Wake Lock is not in every TypeScript DOM lib yet, and the session must not
   depend on the version of the types that happens to be installed. */
interface WakeSentinel {
  release: () => Promise<void>;
  addEventListener?: (type: "release", listener: () => void) => void;
}

interface WakeLockLike {
  request: (type: "screen") => Promise<WakeSentinel>;
}
