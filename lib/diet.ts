import { chatJson } from "./sarvam";
import type { Difficulty } from "./difficulty";

/**
 * A day of eating that agrees with the training.
 *
 * Two rules hold this together. Nothing here is medical: the numbers are
 * ranges, the advice is general, and the screen says so. And the food has to
 * follow the plan, so the day is chosen by today's training type - a pull day
 * and a rest day do not eat the same way.
 *
 * The model writes the day when it can; if Sarvam is unreachable the local
 * builder writes one from the same rules, so the tab is never empty.
 */

export type TrainingType = "push" | "pull" | "legs" | "core" | "cardio" | "full" | "rest";

export interface DietMeal {
  name: string;
  time: string;
  items: string[];
  /** Rough protein in grams for this meal. */
  protein: number;
}

export interface DietDay {
  /** "Pull day eating", "Rest day eating". */
  title: string;
  trainingType: TrainingType;
  summary: string;
  meals: DietMeal[];
  calories: [number, number];
  protein: [number, number];
  notes: string[];
  prefs: string[];
  /** True when Sarvam wrote it; false when it came from the local builder. */
  generated: boolean;
}

export const DEFAULT_PREFS: string[] = [];

const PROTEIN_TARGET: Record<Difficulty, [number, number]> = {
  beginner: [90, 120],
  intermediate: [110, 140],
  advanced: [130, 165],
};

const CALORIES: Record<TrainingType, [number, number]> = {
  push: [2100, 2400],
  pull: [2100, 2400],
  legs: [2200, 2500],
  core: [1900, 2200],
  cardio: [2000, 2300],
  full: [2200, 2500],
  rest: [1800, 2100],
};

/** Meals that carry a training day, in order. */
function mealsFor(type: TrainingType, prefs: string[]): DietMeal[] {
  const veg = prefs.some((p) => /veg|no egg|vegan|plant/i.test(p));
  const noEgg = prefs.some((p) => /no egg|eggless|vegan/i.test(p));
  const noWhey = prefs.some((p) => /no whey|no supplement|no powder/i.test(p));

  const proteinAt = (a: string, b: string) => (veg ? b : a);
  const shake = noWhey ? "Curd rice with peanuts" : "Whey shake with milk";

  const breakfast: DietMeal = {
    name: "Breakfast",
    time: "7:30 am",
    items: noEgg
      ? ["Poha with peanuts", "Banana", "Milk or curd"]
      : ["3 eggs (2 whole, 1 white)", "Two idlis", "Banana"],
    protein: 22,
  };

  const lunch: DietMeal = {
    name: "Lunch",
    time: "1:00 pm",
    items: [
      proteinAt("Grilled chicken, 150 g", "Rajma or chana, one big bowl"),
      "Rice or 3 rotis",
      "Dal and a vegetable",
      "Curd",
    ],
    protein: 35,
  };

  const snack: DietMeal = {
    name: "Evening",
    time: "5:00 pm",
    items: type === "rest" ? ["Fruit", "A handful of nuts"] : [shake, "A handful of peanuts"],
    protein: type === "rest" ? 8 : 25,
  };

  const dinner: DietMeal = {
    name: "Dinner",
    time: "8:30 pm",
    items: [
      proteinAt("Fish or chicken, 150 g", "Paneer or soya chunks, 150 g"),
      "Two rotis",
      "Cooked vegetables",
    ],
    protein: 30,
  };

  if (type === "rest") {
    return [
      breakfast,
      { ...lunch, protein: 28 },
      snack,
      { ...dinner, protein: 24 },
    ];
  }
  return [breakfast, lunch, snack, dinner];
}

/** The day the local builder would write. Also the fallback when Sarvam is down. */
export function localDietDay(type: TrainingType, difficulty: Difficulty, prefs: string[]): DietDay {
  const meals = mealsFor(type, prefs);
  const protein = PROTEIN_TARGET[difficulty] ?? PROTEIN_TARGET.beginner;
  const calories = CALORIES[type] ?? CALORIES.rest;
  const title =
    type === "rest"
      ? "Rest day eating"
      : `${type.charAt(0).toUpperCase() + type.slice(1)} day eating`;

  const summary =
    type === "rest"
      ? "Fewer carbs than a training day, protein kept high so recovery still has what it needs."
      : "Protein at every meal, carbs around the session, and enough water to keep the sets honest.";

  const notes: string[] = [];
  if (type !== "rest") notes.push("Eat the evening meal within an hour or two of training.");
  if (prefs.length) notes.push(`Built around: ${prefs.join(", ")}.`);

  return {
    title,
    trainingType: type,
    summary,
    meals,
    calories,
    protein,
    notes,
    prefs,
    generated: false,
  };
}

const SYSTEM = `You write one day of Indian home-style eating for a gym app.
Rules:
- Return JSON only, matching this shape exactly:
  {"title":string,"summary":string,"meals":[{"name":string,"time":string,"items":string[],"protein":number}],"calories":[number,number],"protein":[number,number],"notes":string[]}
- 4 meals, each with 2 to 4 short items a person in Tamil Nadu would actually eat.
- Respect every preference given. No beef. Keep it simple and cheap.
- If "vegetarian" is a preference: no meat, fish, poultry or eggs in ANY meal, including snacks and shakes.
- Protein and calories are RANGES, never single precise numbers.
- Never mention medical conditions, supplements as medicine, or weight loss drugs.
- No more than 25 words in summary. Notes: at most 2 short lines.`;

export async function buildDietDay(input: {
  type: TrainingType;
  difficulty: Difficulty;
  prefs: string[];
}): Promise<DietDay> {
  const fallback = localDietDay(input.type, input.difficulty, input.prefs);
  try {
    const raw = await chatJson<Partial<DietDay>>(
      [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `Training today: ${input.type}. Level: ${input.difficulty}. Preferences: ${
            input.prefs.length ? input.prefs.join("; ") : "none"
          }. Write the day.`,
        },
      ],
      { temperature: 0.5, maxTokens: 900, timeoutMs: 25_000 },
    );

    const meals = Array.isArray(raw.meals)
      ? raw.meals
          .filter((m) => m && typeof m.name === "string" && Array.isArray(m.items))
          .slice(0, 5)
          .map((m) => ({
            name: String(m.name).slice(0, 40),
            time: String(m.time || "").slice(0, 20),
            items: m.items.filter((i) => typeof i === "string").slice(0, 5).map((i) => String(i).slice(0, 80)),
            protein: Number.isFinite(m.protein) ? Math.max(0, Math.min(80, Number(m.protein))) : 0,
          }))
      : [];

    const range = (v: unknown, fallbackRange: [number, number]): [number, number] => {
      if (Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n))) {
        const a = Number(v[0]);
        const b = Number(v[1]);
        return a <= b ? [a, b] : [b, a];
      }
      return fallbackRange;
    };

    if (meals.length < 3) return fallback;

    // The model is told, but a prompt is not a promise: if she said vegetarian,
    // one chicken item anywhere sends the whole day back to the local builder.
    if (input.prefs.some((p) => /veg/i.test(p))) {
      const meat = /chicken|fish|mutton|beef|pork|prawn|egg/i;
      if (meals.some((m) => m.items.some((i) => meat.test(i)))) return fallback;
    }

    return {
      title: String(raw.title || fallback.title).slice(0, 60),
      trainingType: input.type,
      summary: String(raw.summary || fallback.summary).slice(0, 180),
      meals,
      calories: range(raw.calories, fallback.calories),
      protein: range(raw.protein, fallback.protein),
      notes: Array.isArray(raw.notes)
        ? raw.notes.filter((n) => typeof n === "string").slice(0, 2).map((n) => String(n).slice(0, 140))
        : fallback.notes,
      prefs: input.prefs,
      generated: true,
    };
  } catch {
    return fallback;
  }
}

/* ------------------------------------------------------------------ cache --- */

/**
 * One call per day per training type per preference set. A tab switch or a
 * re-render must never cost a Sarvam call.
 */
const cache = new Map<string, { day: DietDay; at: number }>();
const TTL_MS = 1000 * 60 * 60 * 6;

export function cacheKey(type: TrainingType, difficulty: Difficulty, prefs: string[]): string {
  const day = new Date().toISOString().slice(0, 10);
  return `${day}|${type}|${difficulty}|${prefs.join(",").toLowerCase()}`;
}

export function cachedDietDay(key: string): DietDay | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.day;
}

export function rememberDietDay(key: string, day: DietDay): void {
  cache.set(key, { day, at: Date.now() });
  if (cache.size > 40) {
    const oldest = cache.keys().next().value as string | undefined;
    if (oldest) cache.delete(oldest);
  }
}
