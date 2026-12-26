import { getExercise, nameEn } from "./exercises";
import type { Muscle } from "./muscles";
import { musclesFor } from "./muscles";
import type { Difficulty } from "./difficulty";
import type { SessionPlan } from "./types";

/**
 * The week.
 *
 * A fixed split, not a model call: seven days, each with a focus and the
 * exercises that fill it, so the tab opens instantly and never contradicts
 * today's session. Sets and reps follow the training level.
 */

export interface WeekDay {
  /** 0 = Monday */
  index: number;
  label: string;
  focus: string;
  muscles: Muscle[];
  rest: boolean;
  blocks: { id: string; sets: number; reps: string }[];
}

const SPLIT: { focus: string; muscles: Muscle[]; ids: string[] }[] = [
  { focus: "Push", muscles: ["chest", "shoulders", "triceps"], ids: ["dumbbell_press", "shoulder_press", "pushup", "tricep_pushdown"] },
  { focus: "Pull", muscles: ["back", "biceps"], ids: ["lat_pulldown", "barbell_row", "bicep_curl", "face_pull"] },
  { focus: "Legs", muscles: ["quads", "hamstrings", "glutes", "calves"], ids: ["bodyweight_squat", "romanian_deadlift", "walking_lunge", "calf_raise"] },
  { focus: "Core", muscles: ["abs"], ids: ["plank", "dead_bug", "leg_raise", "russian_twist"] },
  { focus: "Push", muscles: ["chest", "shoulders"], ids: ["dumbbell_press", "lateral_raise", "pushup", "plank"] },
  { focus: "Pull", muscles: ["back", "biceps"], ids: ["seated_cable_row", "lat_pulldown", "bicep_curl", "face_pull"] },
  { focus: "Full body", muscles: [], ids: ["bodyweight_squat", "dumbbell_press", "seated_cable_row", "plank"] },
];

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function shape(d: Difficulty): { sets: number; reps: string } {
  if (d === "advanced") return { sets: 4, reps: "8" };
  if (d === "intermediate") return { sets: 3, reps: "10" };
  return { sets: 3, reps: "12" };
}

/**
 * The week, with today marked and rest days placed around the days she is
 * likely to train. `today` is 0 = Monday.
 */
export function buildWeek(difficulty: Difficulty, today: number, focus: Muscle[] = []): WeekDay[] {
  const dose = shape(difficulty);
  const restDays = new Set([2, 6]);

  return SPLIT.map((day, i) => {
    const rest = restDays.has(i);
    const blocks = rest
      ? []
      : day.ids
          .map((id) => (getExercise(id) ? { id, sets: dose.sets, reps: dose.reps } : null))
          .filter((x): x is { id: string; sets: number; reps: string } => Boolean(x))
          .slice(0, 4);
    return {
      index: i,
      label: DAY_LABELS[i],
      focus: rest ? "Rest" : day.focus,
      muscles: rest ? [] : day.muscles,
      rest,
      blocks,
    };
  }).map((d, i) => (i === today && !d.rest ? { ...d, label: "Today" } : d));
}

/** The plan for today, in the shape the session flow already understands. */
export function planFromWeek(day: WeekDay, difficulty: Difficulty, focus: Muscle[]): SessionPlan {
  const title = day.focus === "Rest" ? "Full body" : day.focus;
  const picked = focus.length
    ? day.blocks.filter((b) => {
        const ex = getExercise(b.id);
        return ex ? musclesFor(ex.pattern).some((m) => focus.includes(m)) : false;
      })
    : day.blocks;
  const blocks = (picked.length >= 2 ? picked : day.blocks).map((b) => ({
    exerciseId: b.id,
    sets: b.sets,
    reps: b.reps,
    restSec: difficulty === "advanced" ? 45 : difficulty === "intermediate" ? 60 : 75,
    load_en: "",
  }));
  return {
    id: `week_${day.index}_${Date.now()}`,
    title_en: title,
    title_spoken: title,
    focus_en: `${title} day · ${blocks.length} exercises`,
    focus_spoken: "",
    blocks,
    createdAt: new Date().toISOString(),
    source: "fallback",
  };
}

export function weekDayName(day: WeekDay): string {
  return day.blocks.map((b) => {
    const ex = getExercise(b.id);
    return ex ? nameEn(ex) : b.id;
  }).join(", ");
}
