import { fitsLevel, getExercise, nameEn, unitFor } from "./exercises";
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
  blocks: { id: string; sets: number; reps: string; unit: "reps" | "sec" }[];
}

const SPLIT: { focus: string; muscles: Muscle[]; ids: string[] }[] = [
  // Ordered easiest first: the level filter keeps what fits, and the top-up
  // fills the day from the harder end, so a beginner's first slots are beginner work.
  { focus: "Push", muscles: ["chest", "shoulders", "triceps"], ids: ["pushup", "tricep_pushdown", "dumbbell_press", "shoulder_press"] },
  { focus: "Pull", muscles: ["back", "biceps"], ids: ["lat_pulldown", "seated_cable_row", "face_pull", "bicep_curl"] },
  { focus: "Legs", muscles: ["quads", "hamstrings", "glutes", "calves"], ids: ["bodyweight_squat", "calf_raise", "walking_lunge", "romanian_deadlift"] },
  { focus: "Core", muscles: ["abs"], ids: ["plank", "dead_bug", "leg_raise", "russian_twist"] },
  { focus: "Push", muscles: ["chest", "shoulders"], ids: ["pushup", "tricep_pushdown", "dumbbell_press", "plank"] },
  { focus: "Pull", muscles: ["back", "biceps"], ids: ["lat_pulldown", "seated_cable_row", "face_pull", "bicep_curl"] },
  { focus: "Full body", muscles: [], ids: ["bodyweight_squat", "pushup", "seated_cable_row", "plank"] },
];

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * The level changes the week for real: fewer sets and easier reps at the start,
 * more work as she goes up. A beginner is not given the advanced dose with a
 * different number printed on it.
 */
function shape(d: Difficulty): { sets: number; reps: string } {
  if (d === "advanced") return { sets: 4, reps: "8" };
  if (d === "intermediate") return { sets: 3, reps: "10" };
  return { sets: 2, reps: "12" };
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
    // Only movements that belong at her level. If that leaves a day too thin,
    // the rest of the list tops it back up rather than leaving a gap.
    const allowed = day.ids.filter((id) => getExercise(id) && fitsLevel(id, difficulty));
    const topUp = day.ids.filter((id) => getExercise(id) && !allowed.includes(id));
    // A beginner gets the movements that fit, not four slots filled with harder
    // work: fewer exercises is the honest way to scale a day down.
    const chosen = (allowed.length >= 2 ? allowed : [...allowed, ...topUp]).slice(0, 4);
    const blocks = rest
      ? []
      : chosen.map((id) => ({
          id,
          sets: dose.sets,
          // A hold is held: 30 seconds at the start, longer as she goes up.
          reps:
            unitFor(id) === "sec"
              ? difficulty === "advanced"
                ? "45"
                : difficulty === "intermediate"
                  ? "40"
                  : "30"
              : dose.reps,
          unit: unitFor(id),
        }));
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
    unit: b.unit,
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
