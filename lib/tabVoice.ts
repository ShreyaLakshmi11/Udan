import { LANGS, langOption, type Lang } from "./lang";
import { focusTitle, labelFor, type Muscle } from "./muscles";
import { buildWeek } from "./week";
import type { Difficulty } from "./difficulty";
import type { GameStats } from "./gamify";
import type { ThemeChoice } from "@/components/ProfileTab";
import type { DietDay, DietStyle, TrainingType } from "./diet";

/**
 * What the microphone answers on each tab.
 *
 * One loop, one voice, one gate; the only thing that changes per screen is what
 * happens with the words. Every answer here is built from the app's own data, so
 * nothing is invented: if the app does not know it, the coach says so and
 * offers what it can do instead.
 */

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

const MUSCLE_WORDS: { re: RegExp; muscle: Muscle }[] = [
  { re: /\bchest|bench|press\b/, muscle: "chest" },
  { re: /\bback|pull up|row\b/, muscle: "back" },
  { re: /\bshoulder|delt/, muscle: "shoulders" },
  { re: /\bbicep/, muscle: "biceps" },
  { re: /\btricep/, muscle: "triceps" },
  { re: /\babs?\b|core/, muscle: "abs" },
  { re: /\bquad|thigh/, muscle: "quads" },
  { re: /\bhamstring/, muscle: "hamstrings" },
  { re: /\bglute|butt/, muscle: "glutes" },
  { re: /\bcalf|calves/, muscle: "calves" },
];

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export interface PlanVoiceCtx {
  difficulty: Difficulty;
  focus: Muscle[];
  todayIndex: number;
  setFocus: (m: Muscle[]) => void;
}

export function answerPlan(text: string, ctx: PlanVoiceCtx): string {
  const t = text.toLowerCase();
  const week = buildWeek(ctx.difficulty, ctx.todayIndex, ctx.focus);

  const dayIdx = DAYS.findIndex((d) => t.includes(d));
  const askedToday = /\btoday\b/.test(t);
  if (dayIdx >= 0 || askedToday) {
    const i = dayIdx >= 0 ? dayIdx : ctx.todayIndex;
    const day = week[i];
    if (!day) return "I lost that day. Ask me again.";
    if (day.rest) return `${cap(DAYS[i])} is a rest day. Walk, stretch, eat.`;
    const names = day.blocks.length;
    return `${cap(DAYS[i])} is ${day.focus}, ${names} exercise${names === 1 ? "" : "s"}.`;
  }

  if (/\brest day/.test(t) && /make|change|move/.test(t)) {
    return "I can't move a rest day by voice yet. Tap the day on the Plan tab.";
  }

  const hit = MUSCLE_WORDS.find((m) => m.re.test(t));
  if (hit) {
    ctx.setFocus([hit.muscle]);
    return `Done. This week is ${focusTitle([hit.muscle])} focus.`;
  }

  return "I can tell you what any day is, or set the week's focus. Try: what is Wednesday, or make it a pull week.";
}

export interface ProgressVoiceCtx {
  stats: GameStats;
  lastTitle: string | null;
}

export function answerProgress(text: string, ctx: ProgressVoiceCtx): string {
  const t = text.toLowerCase();
  const { stats } = ctx;

  if (/streak/.test(t)) {
    return stats.streak > 0
      ? `Your streak is ${stats.streak} day${stats.streak === 1 ? "" : "s"}. Best is ${stats.bestStreak}.`
      : "No streak yet. One session starts it.";
  }
  if (/point|level/.test(t)) {
    return `You are level ${stats.level}, ${stats.levelName}, with ${stats.points} points.`;
  }
  if (/best|heaviest|lift|weight/.test(t)) {
    return "I log sets and reps, not weights, so I can't read a best lift back yet.";
  }
  if (/last|yesterday/.test(t) && ctx.lastTitle) {
    return `Your last session was ${ctx.lastTitle}.`;
  }
  if (/session|set|rep|train|done|week/.test(t)) {
    if (stats.sessions === 0) return "Nothing logged yet. Build a session and the numbers start here.";
    return `${stats.sessions} session${stats.sessions === 1 ? "" : "s"}, ${stats.sets} sets, ${stats.reps} reps so far.`;
  }
  return stats.sessions === 0
    ? "Nothing logged yet. Build a session and I can read your numbers back."
    : `You have ${stats.sessions} sessions and ${stats.reps} reps logged. Ask me about sessions, sets, reps or your streak.`;
}

export interface ProfileVoiceCtx {
  name: string;
  difficulty: Difficulty;
  theme: ThemeChoice;
  lang: Lang;
  setDifficulty: (d: Difficulty) => void;
  setTheme: (t: ThemeChoice) => void;
  setLang: (l: Lang) => void;
}

export function answerProfile(text: string, ctx: ProfileVoiceCtx): string {
  const t = text.toLowerCase();

  const level = (["beginner", "intermediate", "advanced"] as Difficulty[]).find((d) => t.includes(d));
  if (level) {
    ctx.setDifficulty(level);
    return `Set. You are on ${level}.`;
  }
  if (/dark/.test(t)) {
    ctx.setTheme("dark");
    return "Dark mode on.";
  }
  if (/light/.test(t)) {
    ctx.setTheme("light");
    return "Light mode on.";
  }
  if (/system|automatic/.test(t)) {
    ctx.setTheme("system");
    return "Appearance follows the phone now.";
  }
  const spoken = LANGS.find(
    (l) => t.includes(l.label.toLowerCase()) || t.includes(l.native.toLowerCase()),
  );
  if (spoken) {
    ctx.setLang(spoken.id);
    return `Coach language is ${spoken.label} now.`;
  }
  if (/level|difficult/.test(t)) return `You are on ${ctx.difficulty}.`;
  if (/language/.test(t)) return `The coach speaks ${langOption(ctx.lang).label}.`;

  return `You are on ${ctx.difficulty}, ${ctx.theme} appearance, coach in ${langOption(ctx.lang).label}. Say "dark mode", "beginner" or "speak Tamil" to change it.`;
}

export function planGreeting(name: string): string {
  const who = name.trim() ? `${name.trim()}, ` : "";
  return `${who}ask me about your week. For example: what is Wednesday, or make it a pull week.`;
}

export function progressGreeting(name: string): string {
  const who = name.trim() ? `${name.trim()}, ` : "";
  return `${who}ask me how you are doing. For example: how many sessions this week.`;
}

export function profileGreeting(name: string): string {
  const who = name.trim() ? `${name.trim()}, ` : "";
  return `${who}say dark mode, beginner, or speak Tamil, and I will change it.`;
}

/* ------------------------------------------------------------------- diet --- */

export function trainingTypeForFocus(focus: string): TrainingType {
  const f = focus.toLowerCase();
  if (f.includes("rest")) return "rest";
  if (f.includes("push")) return "push";
  if (f.includes("pull")) return "pull";
  if (f.includes("core") || f.includes("abs")) return "core";
  if (f.includes("leg")) return "legs";
  if (f.includes("cardio") || f.includes("run")) return "cardio";
  return "full";
}

export function dietGreeting(name: string, typeLabel: string): string {
  const who = name.trim() ? `${name.trim()}, ` : "";
  return `${who}this is ${typeLabel.toLowerCase()} eating. Ask me what to eat after training, or say vegetarian or non-vegetarian.`;
}

export interface DietVoiceCtx {
  day: DietDay | null;
  typeLabel: string;
  addPref: (pref: string) => void;
  /** Vegetarian or not, said out loud: "I am non vegetarian". */
  setStyle: (style: DietStyle) => void;
}

export function answerDiet(text: string, ctx: DietVoiceCtx): string {
  const t = text.toLowerCase();

  // Non-vegetarian first: "non vegetarian" contains "vegetarian".
  if (/non[\s-]?veg|eat meat|chicken|mutton|fish/.test(t)) {
    ctx.setStyle("non-vegetarian");
    return "Noted. Non-vegetarian from now: chicken, fish and eggs are back in the day.";
  }
  if (/vegetarian|veg only|pure veg|no meat|no chicken|no fish|no egg|eggless/.test(t)) {
    ctx.setStyle("vegetarian");
    return "Noted. Vegetarian from now: no meat, fish or eggs in the day.";
  }

  const pref = /no whey|no supplement|no powder/.test(t) ? "no whey" : null;
  if (pref) {
    ctx.addPref(pref);
    return `Noted. The day is rebuilding around ${pref}.`;
  }

  if (/protein/.test(t)) {
    if (!ctx.day) return "The day is still building. Ask me again in a moment.";
    return `About ${ctx.day.protein[0]} to ${ctx.day.protein[1]} grams of protein today.`;
  }
  if (/calorie|kcal|how much food/.test(t)) {
    if (!ctx.day) return "The day is still building. Ask me again in a moment.";
    return `Roughly ${ctx.day.calories[0]} to ${ctx.day.calories[1]} calories.`;
  }
  if (/after|post workout|post-workout|recover/.test(t)) {
    if (!ctx.day) return "The day is still building. Ask me again in a moment.";
    const meal =
      ctx.day.meals.find((m) => /evening|snack|post/i.test(m.name)) ??
      ctx.day.meals[ctx.day.meals.length - 1];
    return `After training: ${meal.items.slice(0, 3).join(", ")}. That is about ${meal.protein} grams of protein.`;
  }
  if (/what.*eat|meal|food|breakfast|lunch|dinner/.test(t)) {
    if (!ctx.day) return "The day is still building. Ask me again in a moment.";
    const list = ctx.day.meals.map((m) => `${m.name} at ${m.time}`).join(", ");
    return `Today: ${list}.`;
  }

  return "Ask me what to eat after training, how much protein today, or say vegetarian or non-vegetarian.";
}
