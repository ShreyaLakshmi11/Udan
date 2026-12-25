import type { Line } from "./lines";

export type MuscleGroup = "legs" | "push" | "pull" | "core" | "full";

export interface CatalogExercise {
  id: string;
  /** English name, shown on screen. */
  name_en: string;
  /** Tamil name, sent to the voice. */
  name_ta: string;
  group: MuscleGroup;
  equipment: "none" | "dumbbell" | "barbell" | "machine" | "cable";
  pattern: "squat" | "hinge" | "press" | "pull" | "curl" | "raise" | "core" | "lunge" | "calf" | "cardio";
  joints: string[];
  why_en: string;
  why_ta: string;
  cue_en: string;
  cue_ta: string;
}

export interface PlanItem {
  exerciseId: string;
  sets: number;
  reps: string;
  restSec: number;
  load_en: string;
}

export interface SessionPlan {
  id: string;
  title_en: string;
  title_ta: string;
  focus_en: string;
  focus_ta: string;
  blocks: PlanItem[];
  createdAt: string;
  source?: "ai" | "fallback";
}

export interface SetLog {
  block: number;
  set: number;
  reps: number;
  at: string;
}

export type Phase = "ready" | "rest" | "done";

export interface SessionState {
  plan: SessionPlan;
  block: number;
  set: number;
  phase: Phase;
  log: SetLog[];
  swaps: string[];
  startedAt: string;
}

export type Intent = "log_set" | "skip" | "explain" | "swap" | "pain" | "finish" | "chat" | "repeat";

export interface CoachTurn {
  reply_en: string;
  reply_ta: string;
  intent: Intent;
  reps: number | null;
  swap_to: string | null;
  note_en: string | null;
  source?: "ai" | "fallback";
}

export interface CoachResponse {
  turn: CoachTurn;
  state: SessionState;
  restSec: number;
  /** The line to say when the rest ends. */
  next: Line | null;
  current: {
    name_en: string;
    name_ta: string;
    set: number;
    sets: number;
    reps: string;
    cue_en: string;
    cue_ta: string;
    why_en: string;
    why_ta: string;
  } | null;
}

export interface HistoryEntry {
  date: string;
  title_en: string;
  title_ta: string;
  exercises: { id: string; name_en: string; reps: number }[];
  totalSets: number;
  totalReps: number;
}
