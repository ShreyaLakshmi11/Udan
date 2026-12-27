import { userSlug } from "./storage";
import { buildWeek, type WeekDay } from "./week";
import type { Difficulty } from "./difficulty";
import type { Muscle } from "./muscles";

/**
 * What she has done today.
 *
 * One record per username per local date, so a reload finds the same state and
 * a new day starts clean at her midnight, not UTC's. Only a session that was
 * run to the end marks the day done: starting one and walking away does not.
 */
export interface TodayState {
  /** Local date, YYYY-MM-DD. A different date means a fresh day. */
  date: string;
  /** She began a session today, so the evening nudge stays quiet. */
  started: boolean;
  /** A session was finished today. */
  done: boolean;
  /** She put the nudge away. It never comes back today. */
  dismissed: boolean;
  /** Sets logged today, kept so a reload does not lose the count. */
  setsDone: number;
}

const PREFIX = "udan.today.v1.";

/** The local calendar date, in her timezone. */
export function todayKey(d: Date = new Date()): string {
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** 0 = Monday, the same numbering the week uses. */
export function todayIndex(d: Date = new Date()): number {
  return (d.getDay() + 6) % 7;
}

function storageKey(): string {
  const slug = userSlug();
  return slug ? PREFIX + slug : "";
}

export function emptyToday(): TodayState {
  return { date: todayKey(), started: false, done: false, dismissed: false, setsDone: 0 };
}

export function loadToday(): TodayState {
  if (typeof window === "undefined") return emptyToday();
  const key = storageKey();
  if (!key) return emptyToday();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return emptyToday();
    const saved = JSON.parse(raw) as Partial<TodayState>;
    if (saved.date !== todayKey()) return emptyToday();
    return {
      date: saved.date,
      started: Boolean(saved.started),
      done: Boolean(saved.done),
      dismissed: Boolean(saved.dismissed),
      setsDone: Math.max(0, Number(saved.setsDone) || 0),
    };
  } catch {
    return emptyToday();
  }
}

export function saveToday(state: TodayState): TodayState {
  if (typeof window === "undefined") return state;
  const key = storageKey();
  if (!key) return state;
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    /* storage blocked: the screen still works, it just forgets on reload */
  }
  return state;
}

export function markStarted(previous: TodayState): TodayState {
  return saveToday({ ...previous, date: todayKey(), started: true });
}

export function markDone(previous: TodayState, sets: number): TodayState {
  return saveToday({
    ...previous,
    date: todayKey(),
    started: true,
    done: true,
    setsDone: Math.max(previous.setsDone, sets),
  });
}

export function markSets(previous: TodayState, sets: number): TodayState {
  if (sets <= previous.setsDone) return previous;
  return saveToday({ ...previous, date: todayKey(), setsDone: sets });
}

export function dismissNudge(previous: TodayState): TodayState {
  return saveToday({ ...previous, date: todayKey(), dismissed: true });
}

/** Today's row of the week, with today marked. */
export function todayPlan(difficulty: Difficulty, focus: Muscle[] = []): WeekDay {
  const week = buildWeek(difficulty, todayIndex(), focus);
  return week[todayIndex()];
}

/** The nudge waits until the evening, and never on a day already handled. */
export function nudgeDue(state: TodayState, rest: boolean, now: Date = new Date()): boolean {
  if (rest || state.done || state.started || state.dismissed) return false;
  return now.getHours() >= 18;
}

export function totalSets(day: WeekDay | null): number {
  if (!day || day.rest) return 0;
  return day.blocks.reduce((n, b) => n + b.sets, 0);
}
