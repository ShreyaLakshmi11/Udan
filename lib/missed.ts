import type { Difficulty } from "./difficulty";
import type { Muscle } from "./muscles";
import { todayKey } from "./today";
import type { HistoryEntry } from "./types";
import { buildWeek, type WeekDay } from "./week";

/**
 * The days that went by without a session, and the way today pays them back.
 *
 * A missed day is not a debt to be dumped on one session: it is folded into the
 * next training day, one exercise at a time, oldest first, so the work is spread
 * over the days that follow instead of stacking two hard days back to back.
 *
 * Three rules hold this together:
 * - a rest day stays a rest day, and says where the missed work went instead;
 * - today never takes on more than one extra block, whatever was missed;
 * - the block comes from the week's own plan at her level, so nothing here
 *   invents a dose she has not chosen.
 */

export interface MissedSession {
  /** Local date, YYYY-MM-DD. */
  date: string;
  /** 0 = Monday. */
  index: number;
  focus: string;
  /** "yesterday", or "on Tue 23 Dec". */
  when: string;
}

export interface Rebalance {
  /** Today, with the missed work folded in when there is any. */
  day: WeekDay;
  /** The plain line the plan screen shows, or null when nothing was missed. */
  note: string | null;
  /** The missed day today is covering, if any. */
  covered: MissedSession | null;
}

/** How far back a day still counts as missed. */
const LOOKBACK = 6;

function localDay(d: Date): string {
  return todayKey(d);
}

function whenLabel(d: Date, back: number): string {
  if (back === 1) return "yesterday";
  const text = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return `on ${text}`;
}

/**
 * The training days in the last week that have no finished session.
 *
 * Nothing counts before her first session: a phone she has just set up is not
 * already behind. Rest days never count. Newest first.
 */
export function missedSessions(
  history: HistoryEntry[],
  difficulty: Difficulty,
  focus: Muscle[] = [],
  now: Date = new Date(),
): MissedSession[] {
  if (history.length === 0) return [];
  const done = new Set(history.map((h) => h.date));
  const first = history.map((h) => h.date).sort()[0];
  const out: MissedSession[] = [];

  for (let back = 1; back <= LOOKBACK; back += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    const key = localDay(d);
    if (key < first) break;
    if (done.has(key)) continue;
    const index = (d.getDay() + 6) % 7;
    const day = buildWeek(difficulty, index, focus)[index];
    if (day.rest) continue;
    out.push({ date: key, index, focus: day.focus, when: whenLabel(d, back) });
  }

  return out;
}

/**
 * Today's plan, rebuilt to carry what was missed.
 *
 * The oldest missed day is the one today covers, so a run of missed days is
 * paid off in the order it happened rather than the last one swallowing the
 * rest. One block is added, never a whole second session.
 */
export function rebalanceDay(
  day: WeekDay,
  missed: MissedSession[],
  difficulty: Difficulty,
  focus: Muscle[] = [],
): Rebalance {
  if (missed.length === 0) return { day, note: null, covered: null };

  // Oldest first: the work is covered in the order it was missed.
  const queue = [...missed].reverse();
  const covered = queue[0];
  // Only a different focus is worth naming: "Push yesterday waits" under a
  // Push line reads like a stutter.
  const waiting = queue.slice(1).filter((m) => m.focus !== covered.focus);
  const restLine = waiting.length
    ? ` ${waiting[0].focus} ${waiting[0].when} waits for the next session.`
    : "";

  if (day.rest) {
    return {
      day,
      note: `You missed ${covered.focus} ${covered.when}. Today is a rest day, so the next training day covers it.${restLine}`,
      covered,
    };
  }

  // The missed day's own first exercise, at her level. If today already has it,
  // the second one carries the same muscle group.
  const missedDay = buildWeek(difficulty, covered.index, focus)[covered.index];
  const already = new Set(day.blocks.map((b) => b.id));
  const extra = missedDay.blocks.find((b) => !already.has(b.id)) ?? missedDay.blocks[0];
  const blocks = extra && day.blocks.length < 5 ? [...day.blocks, extra] : day.blocks;

  return {
    day: { ...day, blocks },
    note: `You missed ${covered.focus} ${covered.when}, so today covers it.${restLine}`,
    covered,
  };
}
