import type { Pattern } from "./types";

/**
 * Muscle groups, and which of them an exercise works.
 *
 * The catalog already says what pattern a movement is (squat, hinge, press,
 * pull, curl, raise, core, lunge, calf). That is enough to light up a body map
 * without tagging all thirty exercises by hand, and it stays true when the
 * catalog grows.
 */
export type Muscle =
  | "chest"
  | "back"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "abs"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "calves";

export const MUSCLES: { id: Muscle; label: string; side: "front" | "back" }[] = [
  { id: "chest", label: "Chest", side: "front" },
  { id: "abs", label: "Abs", side: "front" },
  { id: "shoulders", label: "Shoulders", side: "front" },
  { id: "biceps", label: "Biceps", side: "front" },
  { id: "quads", label: "Quads", side: "front" },
  { id: "calves", label: "Calves", side: "front" },
  { id: "back", label: "Back", side: "back" },
  { id: "triceps", label: "Triceps", side: "back" },
  { id: "glutes", label: "Glutes", side: "back" },
  { id: "hamstrings", label: "Hamstrings", side: "back" },
];

const BY_PATTERN: Record<Pattern, Muscle[]> = {
  squat: ["quads", "glutes"],
  hinge: ["hamstrings", "glutes", "back"],
  press: ["chest", "shoulders", "triceps"],
  pull: ["back", "biceps"],
  curl: ["biceps"],
  raise: ["shoulders"],
  core: ["abs"],
  lunge: ["quads", "glutes"],
  calf: ["calves"],
  cardio: ["quads", "calves"],
};

export function musclesFor(pattern: Pattern): Muscle[] {
  return BY_PATTERN[pattern] ?? [];
}

export function labelFor(m: Muscle): string {
  return MUSCLES.find((x) => x.id === m)?.label ?? m;
}

/** The one-line name for a focus selection, for a plan title. */
export function focusTitle(selected: Muscle[]): string {
  if (selected.length === 0) return "Full body";
  if (selected.length <= 2) return selected.map(labelFor).join(" & ");
  return `${labelFor(selected[0])} focus`;
}
