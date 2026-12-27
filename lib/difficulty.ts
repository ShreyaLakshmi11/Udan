/**
 * Training level.
 *
 * Three levels, and they change the session for real: sets, reps, rest and how
 * heavy the exercise choice is. The same numbers also scale the points a
 * session earns, so a harder session is worth more without touching the level
 * thresholds that already exist.
 *
 * Kept in one file because three places need the same numbers: the plan prompt,
 * the offline plan, and the coach's voice.
 */

export type Difficulty = "beginner" | "intermediate" | "advanced";

export interface DifficultyOption {
  id: Difficulty;
  label: string;
  /** One line under the chips. */
  note: string;
  /** How the plan is scaled, in the words the model gets. */
  guidance: string;
  /** What the coach keeps in mind while she trains. */
  coach: string;
}

export const DIFFICULTIES: DifficultyOption[] = [
  {
    id: "beginner",
    label: "Beginner",
    note: "Fewer sets, longer rest, easier movements. Good for the first month.",
    guidance:
      "2 to 3 sets per block, 10 to 12 reps, rest 75 to 90 seconds, mostly bodyweight and machines, one main lift only, nothing technical.",
    coach:
      "She is a beginner: keep cues simple, one thing at a time, praise the set, and remind her to rest fully between sets.",
  },
  {
    id: "intermediate",
    label: "Intermediate",
    note: "Three to four sets, normal rest, free weights in the mix.",
    guidance:
      "3 to 4 sets per block, 8 to 12 reps, rest 60 to 75 seconds, free weights and cables are fine, two main lifts.",
    coach:
      "She trains regularly: cue form precisely, push the last rep a little, and keep the rest honest.",
  },
  {
    id: "advanced",
    label: "Advanced",
    note: "More volume, shorter rest, harder variations.",
    guidance:
      "4 to 5 sets per block, 6 to 10 reps (or 45 to 60 second holds), rest 45 to 60 seconds, barbell and free-weight lifts, superset-friendly.",
    coach:
      "She is advanced: be brief, cue technique sharply, keep rest short, and do not over-explain.",
  },
];

export const DEFAULT_DIFFICULTY: Difficulty = "beginner";

export function isDifficulty(value: unknown): value is Difficulty {
  return value === "beginner" || value === "intermediate" || value === "advanced";
}

export function difficultyOption(d: Difficulty): DifficultyOption {
  return DIFFICULTIES.find((x) => x.id === d) ?? DIFFICULTIES[0];
}

/** Points are worth more on a harder session, on the same level thresholds. */
export const POINTS_MULT: Record<Difficulty, number> = {
  beginner: 1,
  intermediate: 1.15,
  advanced: 1.3,
};

/** The plan's own numbers, applied to whatever the model or the fallback returns. */
export function planShape(d: Difficulty): { sets: [number, number]; rest: [number, number] } {
  if (d === "advanced") return { sets: [4, 5], rest: [45, 60] };
  if (d === "intermediate") return { sets: [3, 4], rest: [60, 75] };
  return { sets: [2, 3], rest: [75, 90] };
}

/**
 * Make the plan match the level. The model is told what to do, but a prompt is
 * not a guarantee, so the numbers are clamped here as well: sets and rest move
 * to the level's range, and reps get a nudge (holds get longer, reps get harder
 * as the level goes up).
 */
export function scalePlan<
  T extends { sets: number; reps: string; restSec: number; unit?: "reps" | "sec" },
>(
  blocks: T[],
  d: Difficulty,
): T[] {
  const shape = planShape(d);
  return blocks.map((b, i) => {
    const sets = Math.min(shape.sets[1], Math.max(shape.sets[0], Math.round(b.sets)));
    const restSec = Math.min(shape.rest[1], Math.max(shape.rest[0], Math.round(b.restSec)));
    // A hold is counted in seconds: it scales in seconds and keeps its unit.
    const timed = b.unit === "sec" ? Number(/(\d+)/.exec(b.reps)?.[1] ?? 30) : null;
    const written = /(\d+)\s*sec/i.exec(b.reps);
    let reps = b.reps;
    if (timed !== null) {
      const target = d === "advanced" ? timed + 15 : d === "intermediate" ? timed + 5 : timed;
      reps = String(Math.min(90, Math.max(20, target)));
    } else if (written) {
      const base = Number(written[1]);
      const target = d === "advanced" ? base + 15 : d === "intermediate" ? base + 5 : base;
      reps = `${Math.min(90, Math.max(20, target))} sec`;
    } else {
      const n = /\d+/.exec(b.reps);
      if (n) {
        const base = Number(n[0]);
        const target =
          d === "advanced" ? base + 2 : d === "intermediate" ? base + 1 : Math.max(6, base - 2);
        reps = b.reps.replace(n[0], String(Math.min(20, target)));
      }
    }
    // The first block is the warm-up: never more sets than the rest.
    const capped = i === 0 ? Math.min(sets, shape.sets[0] + 1) : sets;
    return { ...b, sets: capped, reps, restSec };
  });
}
