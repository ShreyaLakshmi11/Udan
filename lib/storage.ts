import { getExercise, nameEn } from "./exercises";
import type { HistoryEntry, SessionPlan, SessionState } from "./types";

const KEY = "udan.history.v1";
const MAX = 10;

export function loadHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryEntry[];
    return Array.isArray(parsed) ? parsed.slice(-MAX) : [];
  } catch {
    return [];
  }
}

export function sessionToHistory(state: SessionState): HistoryEntry {
  const byBlock = new Map<number, number>();
  for (const l of state.log) {
    byBlock.set(l.block, Math.max(byBlock.get(l.block) || 0, l.reps));
  }
  return {
    date: new Date().toISOString().slice(0, 10),
    title_en: state.plan.title_en,
    title_spoken: state.plan.title_spoken,
    exercises: state.plan.blocks.map((b, i) => ({
      id: b.exerciseId,
      name_en: getExercise(b.exerciseId) ? nameEn(getExercise(b.exerciseId)!) : b.exerciseId,
      reps: byBlock.get(i) || 0,
    })),
    totalSets: state.log.length,
    totalReps: state.log.reduce((n, l) => n + l.reps, 0),
  };
}

export function saveSession(state: SessionState): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  const entry = sessionToHistory(state);
  const all = [...loadHistory(), entry].slice(-MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked - the session still finished */
  }
  return all;
}

export function clearHistory(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export type { SessionPlan };
