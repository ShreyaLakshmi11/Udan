import type { Difficulty } from "./difficulty";
import type { Lang, SpokenLang } from "./lang";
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
  /** "reps" for a movement, "sec" for a hold. A plank is not 12 of anything. */
  unit?: "reps" | "sec";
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
  /** Load for the set, when it was said or typed. Null for bodyweight. */
  weightKg?: number | null;
  /** How hard it felt, 1-10. Optional. */
  rpe?: number | null;
  kind?: "normal" | "warmup" | "drop" | "failure";
  at: string;
}

export type Phase = "ready" | "rest" | "done";

export interface SessionState {
  plan: SessionPlan;
  /** What she trains at: scales the plan, the coach's tone and the points. */
  difficulty: Difficulty;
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
  | "next_exercise"
  | "undo"
  | "back"
  | "restart"
  | "ask";

export interface CoachTurn {
  /** Load she said or typed with the set, in kilos. */
  weightKg?: number | null;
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
  /** Set when the answer is a question the screen should answer with live numbers. */
  ask?: "sets" | "time" | "weight" | "now" | null;
  /** The language reply_spoken is actually written in, and the voice to read it with. */
  lang_used: Lang;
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
  difficulty?: Difficulty;
  title_en: string;
  title_spoken: string;
  exercises: { id: string; name_en: string; reps: number }[];
  totalSets: number;
  totalReps: number;
}
