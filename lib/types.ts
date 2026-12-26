import type { SpokenLang } from "./lang";
import type { Line } from "./lines";

export type MuscleGroup = "legs" | "push" | "pull" | "core" | "full";
export type Equipment = "none" | "dumbbell" | "barbell" | "machine" | "cable";
export type Pattern =
  | "squat"
  | "hinge"
  | "press"
  | "pull"
  | "curl"
  | "raise"
  | "core"
  | "lunge"
  | "calf"
  | "cardio";

export interface CatalogExercise {
  id: string;
  /** Spoken name in every supported language. */
  name: Record<SpokenLang, string>;
  group: MuscleGroup;
  equipment: Equipment;
  pattern: Pattern;
  joints: string[];
  /** One line of English, for the screen and for the model's context. */
  why_en: string;
  /** The card's how-to, in English: position, movement, the mistake to avoid. */
  steps: { setup: string; move: string; avoid: string };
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
  /** The same title in her language, for the voice. */
  title_spoken: string;
  focus_en: string;
  focus_spoken: string;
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

export type Intent =
  | "log_set"
  | "skip"
  | "explain"
  | "swap"
  | "pain"
  | "finish"
  | "chat"
  | "repeat"
  | "pause"
  | "resume"
  | "next_exercise";

export interface CoachTurn {
  reply_en: string;
  /** The spoken version, in the session language. */
  reply_spoken: string;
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
  /** What the client should do with the set timer, if anything. */
  timer: "start" | "pause" | "resume" | null;
  current: {
    name_en: string;
    name_spoken: string;
    set: number;
    sets: number;
    reps: string;
    cue_spoken: string;
    why_en: string;
    why_spoken: string;
  } | null;
}

export interface HistoryEntry {
  date: string;
  title_en: string;
  title_spoken: string;
  exercises: { id: string; name_en: string; reps: number }[];
  totalSets: number;
  totalReps: number;
}
