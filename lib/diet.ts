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

/**
 * What she eats. Chosen on the Diet tab, and the day follows it: a vegetarian
 * day has no meat, fish or egg anywhere, not even in the shake.
 */
export type DietStyle = "vegetarian" | "non-vegetarian";

export const DIET_STYLES: { id: DietStyle; label: string; note: string }[] = [
  {
    id: "vegetarian",
    label: "Vegetarian",
    note: "No meat, fish or eggs anywhere in the day. Dal, paneer, soya and curd carry the protein.",
  },
  {
    id: "non-vegetarian",
    label: "Non-vegetarian",
    note: "Chicken, fish and eggs are on the table, with dal and vegetables alongside.",
  },
];

export function isDietStyle(value: unknown): value is DietStyle {
  return value === "vegetarian" || value === "non-vegetarian";
}

/**
 * The style to build from. A caller that has not been updated yet, or a saved
 * preference from before the choice existed, still gets a sensible answer
 * instead of a day with no rules at all.
 */
export function resolveDietStyle(style: unknown, prefs: string[]): DietStyle {
  if (isDietStyle(style)) return style;
  const vegPref = prefs.some((p) => /veg/i.test(p) && !/non/i.test(p));
  return vegPref ? "vegetarian" : "non-vegetarian";
}

export interface DietMeal {
  name: string;
  time: string;
  items: string[];
  /** Rough protein in grams for this meal. */
  protein: number;
}

/** Where the day's numbers came from: her weight, or her level as a fallback. */
export type DietBasis = "weight" | "level";

export interface DietDay {
  /** "Pull day eating", "Rest day eating". */
  title: string;
  trainingType: TrainingType;
  summary: string;
  meals: DietMeal[];
  calories: [number, number];
  protein: [number, number];
  /** "weight" when the ranges were worked out from the weight she entered. */
  basis: DietBasis;
  weightKg: number | null;
  notes: string[];
  prefs: string[];
  /** Vegetarian or not: the choice the whole day was built around. */
  style: DietStyle;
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

/**
 * Protein and calories from her own weight, which is the honest way to do it:
 * protein scales with body weight, not with a label like "intermediate".
 *
 * Training days: 1.6 to 2.0 g of protein per kg, and roughly 31 to 35 kcal per
 * kg for an adult training at this level. Rest days: 1.4 to 1.7 g and 28 to 31
 * kcal. Rounded outward to a tidy range, because this is guidance, not a
 * prescription.
 */
export function targetsForWeight(
  weightKg: number,
  type: TrainingType,
): { protein: [number, number]; calories: [number, number] } {
  const rest = type === "rest";
  const proteinPerKg: [number, number] = rest ? [1.4, 1.7] : [1.6, 2.0];
  const kcalPerKg: [number, number] = rest ? [28, 31] : [31, 35];
  const round = (v: number, step: number) => Math.round(v / step) * step;
  const loP = round(weightKg * proteinPerKg[0], 5);
  const hiP = round(weightKg * proteinPerKg[1], 5);
  const loC = round(weightKg * kcalPerKg[0], 50);
  const hiC = round(weightKg * kcalPerKg[1], 50);
  return {
    protein: [Math.max(40, loP), Math.max(45, hiP)],
    calories: [Math.max(1200, loC), Math.max(1300, hiC)],
  };
}

/** Meals that carry a training day, in order. */
function mealsFor(type: TrainingType, prefs: string[], style: DietStyle): DietMeal[] {
  const veg = style === "vegetarian";
  // A vegetarian day cannot have eggs either, whatever the extra chips say.
  const noEgg = veg || prefs.some((p) => /no egg|eggless|vegan/i.test(p));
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
export function localDietDay(
  type: TrainingType,
  difficulty: Difficulty,
  prefs: string[],
  weightKg: number | null = null,
  style: DietStyle = "non-vegetarian",
): DietDay {
  const meals = mealsFor(type, prefs, style);
  const fromWeight = weightKg !== null ? targetsForWeight(weightKg, type) : null;
  const protein = fromWeight ? fromWeight.protein : PROTEIN_TARGET[difficulty] ?? PROTEIN_TARGET.beginner;
  const calories = fromWeight ? fromWeight.calories : CALORIES[type] ?? CALORIES.rest;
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
  // With her weight, the protein target is the thing the day has to reach, so
  // say how to get there meal by meal instead of leaving a range at the top.
  if (fromWeight) {
    const perMeal = Math.round((fromWeight.protein[0] + fromWeight.protein[1]) / 8 / 5) * 5;
    notes.push(`About ${perMeal} g of protein at each of the four meals gets you to the range.`);
  }
  // The meals here are a fixed plate, so the portions move with her weight
  // instead of pretending the same plate fits everyone.
  if (weightKg !== null && weightKg >= 75) {
    notes.push("Bigger portions for your weight: an extra roti and a second serving of the protein at lunch and dinner.");
  } else if (weightKg !== null && weightKg <= 50) {
    notes.push("Smaller portions for your weight: one roti less at lunch and dinner, keep the protein.");
  }
  if (prefs.length) notes.push(`Built around: ${prefs.join(", ")}.`);
  if (style === "vegetarian") notes.push("Vegetarian day: no meat, fish or eggs.");

  return {
    title,
    trainingType: type,
    summary,
    meals,
    calories,
    protein,
    basis: fromWeight ? "weight" : "level",
    weightKg,
    notes,
    prefs,
    style,
    generated: false,
  };
}

const SYSTEM = `You write one day of Indian home-style eating for a gym app.
Rules:
- Return JSON only, matching this shape exactly:
  {"title":string,"summary":string,"meals":[{"name":string,"time":string,"items":string[],"protein":number}],"calories":[number,number],"protein":[number,number],"notes":string[]}
- 4 meals, each with 2 to 4 short items a person in Tamil Nadu would actually eat.
- Respect every preference given. No beef. Keep it simple and cheap.
- If the diet is "vegetarian": no meat, fish, poultry or eggs in ANY meal, including snacks and shakes.
- If the diet is "non-vegetarian": chicken, fish or eggs can appear, but at least one meal stays vegetarian.
- Protein and calories are RANGES, never single precise numbers.
- If daily targets are given, the meals must roughly add up to them. Protein follows the weight, not the level.
- Say nothing about the person's weight beyond the food itself.
- Never mention medical conditions, supplements as medicine, or weight loss drugs.
- No more than 25 words in summary. Notes: at most 2 short lines.`;

/**
 * The model is asked for ranges near the target, and a prompt is not a promise.
 * If its numbers land more than 40% away from the target worked out for her
 * weight, the target wins: a day of food that does not match the protein it is
 * supposed to carry is worse than a plain one.
 */
function closeTo(given: [number, number], target: [number, number]): [number, number] {
  const near = (a: number, b: number) => Math.abs(a - b) / Math.max(1, b) <= 0.4;
  return near(given[0], target[0]) && near(given[1], target[1]) ? given : target;
}

export async function buildDietDay(input: {
  type: TrainingType;
  difficulty: Difficulty;
  prefs: string[];
  weightKg?: number | null;
  style?: DietStyle;
}): Promise<DietDay> {
  const weightKg = typeof input.weightKg === "number" ? input.weightKg : null;
  const style = resolveDietStyle(input.style, input.prefs);
  const fallback = localDietDay(input.type, input.difficulty, input.prefs, weightKg, style);
  try {
    const raw = await chatJson<Partial<DietDay>>(
      [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `Training today: ${input.type}. Weight: ${
            weightKg !== null ? `${weightKg} kg` : "not given"
          }. Daily targets: protein ${fallback.protein[0]}-${fallback.protein[1]} g, calories ${
            fallback.calories[0]
          }-${fallback.calories[1]} kcal. Level: ${input.difficulty} (secondary: use it only to bias carbs around the session, never the protein). Preferences: ${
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

    // The model is told, but a prompt is not a promise: on a vegetarian day one
    // chicken item anywhere sends the whole day back to the local builder.
    if (style === "vegetarian") {
      const meat = /chicken|fish|mutton|beef|pork|prawn|egg/i;
      if (meals.some((m) => m.items.some((i) => meat.test(i)))) return fallback;
    }

    return {
      title: String(raw.title || fallback.title).slice(0, 60),
      trainingType: input.type,
      summary: String(raw.summary || fallback.summary).slice(0, 180),
      meals,
      calories: closeTo(range(raw.calories, fallback.calories), fallback.calories),
      protein: closeTo(range(raw.protein, fallback.protein), fallback.protein),
      basis: fallback.basis,
      weightKg,
      notes: Array.isArray(raw.notes)
        ? raw.notes.filter((n) => typeof n === "string").slice(0, 2).map((n) => String(n).slice(0, 140))
        : fallback.notes,
      prefs: input.prefs,
      style,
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

export function cacheKey(
  type: TrainingType,
  difficulty: Difficulty,
  prefs: string[],
  weightKg: number | null = null,
  style: DietStyle = "non-vegetarian",
): string {
  const day = new Date().toISOString().slice(0, 10);
  // Her weight is part of the key: changing it must not serve yesterday's numbers.
  // So is the diet: vegetarian and non-vegetarian are different days.
  return `${day}|${type}|${difficulty}|${weightKg === null ? "nw" : Math.round(weightKg)}|${style}|${prefs.join(",").toLowerCase()}`;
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
