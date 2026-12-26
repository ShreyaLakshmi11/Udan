/**
 * Points, streaks and levels, worked out from the sessions she actually did.
 *
 * Nothing is stored: every number here is derived from the history that already
 * exists (Postgres when it is configured, the browser copy when it is not), so
 * points can never drift from the sessions and nothing is awarded that she did
 * not do.
 *
 *  - 25 points for finishing a session, plus 2 for every set logged.
 *  - A streak bonus of 5 points per consecutive day, once the streak is 2+.
 *  - Levels are fixed thresholds, so the next one is always a real number.
 */

import { POINTS_MULT, type Difficulty } from "./difficulty";

export interface GameInput {
  /** YYYY-MM-DD, local time. */
  date: string;
  sets: number;
  reps: number;
  /** The level it was trained at, so harder sessions are worth more. */
  difficulty?: Difficulty;
}

export interface GameStats {
  points: number;
  sessions: number;
  sets: number;
  reps: number;
  streak: number;
  bestStreak: number;
  level: number;
  levelName: string;
  /** Points earned inside the current level. */
  intoLevel: number;
  /** Points the current level spans. */
  levelSpan: number;
  toNext: number;
  nextName: string | null;
  lastDate: string | null;
}

export const POINTS_PER_SESSION = 25;
export const POINTS_PER_SET = 2;
export const STREAK_BONUS = 5;

const LEVELS: { at: number; name: string }[] = [
  { at: 0, name: "First rep" },
  { at: 120, name: "Warm-up" },
  { at: 300, name: "Regular" },
  { at: 550, name: "Committed" },
  { at: 900, name: "Strong" },
  { at: 1400, name: "Relentless" },
  { at: 2000, name: "Udan" },
];

export function pointsForSession(sets: number, difficulty: Difficulty = "beginner"): number {
  const done = Math.max(0, Math.round(sets));
  // Nothing logged, nothing scored: finishing a session with no sets in it is
  // not a workout, and the reward screen must not pretend it was.
  if (done === 0) return 0;
  const base = POINTS_PER_SESSION + POINTS_PER_SET * done;
  return Math.round(base * (POINTS_MULT[difficulty] ?? 1));
}

export function localDay(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
}

function streakFrom(days: string[], today: string): { current: number; best: number } {
  const unique = [...new Set(days.filter(Boolean))].sort();
  if (unique.length === 0) return { current: 0, best: 0 };

  let best = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i += 1) {
    if (dayNumber(unique[i]) - dayNumber(unique[i - 1]) === 1) run += 1;
    else run = 1;
    best = Math.max(best, run);
  }

  // A streak is alive until a whole day passes without training.
  const todayN = dayNumber(today);
  const last = dayNumber(unique[unique.length - 1]);
  if (todayN - last > 1) return { current: 0, best };

  let current = 1;
  for (let i = unique.length - 1; i > 0; i -= 1) {
    if (dayNumber(unique[i]) - dayNumber(unique[i - 1]) === 1) current += 1;
    else break;
  }
  return { current, best };
}

/** The level a points total sits in, without needing a session list. */
export function levelFor(points: number): { level: number; name: string } {
  let index = 0;
  for (let i = 0; i < LEVELS.length; i += 1) if (points >= LEVELS[i].at) index = i;
  return { level: index + 1, name: LEVELS[index].name };
}

export function statsFrom(inputs: GameInput[], today = localDay(new Date())): GameStats {
  const sessions = inputs.length;
  const sets = inputs.reduce((n, s) => n + Math.max(0, s.sets), 0);
  const reps = inputs.reduce((n, s) => n + Math.max(0, s.reps), 0);
  const { current: streak, best: bestStreak } = streakFrom(inputs.map((s) => s.date), today);

  const base = inputs.reduce((n, s) => n + pointsForSession(s.sets, s.difficulty ?? "beginner"), 0);
  const bonus = streak >= 2 ? STREAK_BONUS * streak : 0;
  const points = base + bonus;

  let index = 0;
  for (let i = 0; i < LEVELS.length; i += 1) if (points >= LEVELS[i].at) index = i;
  const level = index + 1;
  const floorAt = LEVELS[index].at;
  const ceilAt = LEVELS[index + 1]?.at ?? null;

  return {
    points,
    sessions,
    sets,
    reps,
    streak,
    bestStreak,
    level,
    levelName: LEVELS[index].name,
    intoLevel: points - floorAt,
    levelSpan: ceilAt === null ? points - floorAt : ceilAt - floorAt,
    toNext: ceilAt === null ? 0 : ceilAt - points,
    nextName: LEVELS[index + 1]?.name ?? null,
    lastDate: inputs.length ? inputs.map((s) => s.date).sort().slice(-1)[0] : null,
  };
}
