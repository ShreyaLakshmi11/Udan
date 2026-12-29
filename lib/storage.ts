import type { DietStyle } from "./diet";
import { isDifficulty, type Difficulty } from "./difficulty";
import { getExercise, nameEn } from "./exercises";
import { isLang, type Lang } from "./lang";
import type { HistoryEntry, SessionPlan, SessionState } from "./types";

const LEGACY_KEY = "udan.history.v1";
const KEY_PREFIX = "udan.history.v2.";
const MAX = 10;

/**
 * Everything personal belongs to the username that was typed on the way in.
 *
 * There are no accounts here, so the username is just a local key: the same
 * name finds the same sessions, weight, measurements, level and food choices,
 * a different name starts clean, and nothing leaves the browser. A name with
 * no latin characters still gets a stable key.
 */
export function slugOf(name: string): string {
  const clean = name.trim().toLowerCase();
  if (!clean) return "";
  const slug = clean.replace(/\s+/g, "-").replace(/[^a-z0-9\-_]/g, "");
  if (slug) return slug.slice(0, 40);
  let h = 0;
  for (let i = 0; i < clean.length; i += 1) h = (h * 31 + clean.charCodeAt(i)) >>> 0;
  return `u${h.toString(36)}`;
}

export function userSlug(): string {
  if (typeof window === "undefined") return "";
  let name = "";
  try {
    name = window.localStorage.getItem("udan.name.v1") || "";
  } catch {
    return "";
  }
  return slugOf(name);
}

/** One person's key for a setting. Empty when nobody is signed in. */
function perUser(base: string, slug: string = userSlug()): string {
  return slug ? `${base}.${slug}` : "";
}

export function historyKey(): string {
  const slug = userSlug();
  return slug ? KEY_PREFIX + slug : LEGACY_KEY;
}

/** A session saved before usernames existed still belongs to the first one. */
export function adoptLegacyHistory(): void {
  if (typeof window === "undefined") return;
  try {
    const key = historyKey();
    if (key === LEGACY_KEY) return;
    if (window.localStorage.getItem(key)) return;
    const legacy = window.localStorage.getItem(LEGACY_KEY);
    if (legacy) window.localStorage.setItem(key, legacy);
  } catch {
    /* storage blocked */
  }
}

export function loadHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(historyKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryEntry[];
    return Array.isArray(parsed) ? parsed.slice(-MAX) : [];
  } catch {
    return [];
  }
}

export function sessionToHistory(state: SessionState): HistoryEntry {
  const byBlock = new Map<number, number>();
  for (const l of state.log) {
    byBlock.set(l.block, Math.max(byBlock.get(l.block) || 0, l.reps));
  }
  return {
    date: new Date().toISOString().slice(0, 10),
    difficulty: state.difficulty,
    title_en: state.plan.title_en,
    title_spoken: state.plan.title_spoken,
    exercises: state.plan.blocks.map((b, i) => ({
      id: b.exerciseId,
      name_en: getExercise(b.exerciseId) ? nameEn(getExercise(b.exerciseId)!) : b.exerciseId,
      reps: byBlock.get(i) || 0,
    })),
    totalSets: state.log.length,
    totalReps: state.log.reduce((n, l) => n + l.reps, 0),
  };
}

export function saveSession(state: SessionState): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  const entry = sessionToHistory(state);
  const all = [...loadHistory(), entry].slice(-MAX);
  try {
    window.localStorage.setItem(historyKey(), JSON.stringify(all));
  } catch {
    /* storage full or blocked - the session still finished */
  }
  return all;
}

export function clearHistory(): void {
  try {
    window.localStorage.removeItem(historyKey());
  } catch {
    /* ignore */
  }
}

export type { SessionPlan };

/* ---------------------------------------------------------------- measurements --- */

const WEIGHT_KEY = "udan.weight.v1";

/** The weight she typed at the profile step, or in Profile later. Per username. */
export function loadWeight(): number | null {
  if (typeof window === "undefined") return null;
  const slug = userSlug();
  if (!slug) return null;
  try {
    const raw = window.localStorage.getItem(`${WEIGHT_KEY}.${slug}`);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n >= 25 && n <= 250 ? n : null;
  } catch {
    return null;
  }
}

export function saveWeight(kg: number | null): void {
  if (typeof window === "undefined") return;
  const slug = userSlug();
  if (!slug) return;
  try {
    if (kg === null) window.localStorage.removeItem(`${WEIGHT_KEY}.${slug}`);
    else window.localStorage.setItem(`${WEIGHT_KEY}.${slug}`, String(Math.round(kg * 10) / 10));
  } catch {
    /* storage blocked */
  }
}

const MEASURE_KEY = "udan.measure.v1";

export interface Measure {
  date: string;
  weightKg: number | null;
  bodyFat: number | null;
}

export function loadMeasures(): Measure[] {
  if (typeof window === "undefined") return [];
  const key = perUser(MEASURE_KEY);
  if (!key) return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as Measure[]) : [];
    return Array.isArray(parsed) ? parsed.slice(-90) : [];
  } catch {
    return [];
  }
}

export function saveMeasure(entry: Measure): Measure[] {
  if (typeof window === "undefined") return [];
  const key = perUser(MEASURE_KEY);
  if (!key) return [];
  const all = [...loadMeasures().filter((m) => m.date !== entry.date), entry]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-90);
  try {
    window.localStorage.setItem(key, JSON.stringify(all));
  } catch {
    /* storage blocked */
  }
  return all;
}

/* ------------------------------------------------------------------- diet --- */

const DIET_PREFS_KEY = "udan.dietprefs.v1";

export function loadDietPrefs(): string[] {
  if (typeof window === "undefined") return [];
  const key = perUser(DIET_PREFS_KEY);
  if (!key) return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((p) => typeof p === "string").slice(0, 4) : [];
  } catch {
    return [];
  }
}

export function saveDietPrefs(prefs: string[]): void {
  const key = perUser(DIET_PREFS_KEY);
  if (!key) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(prefs.slice(0, 4)));
  } catch {
    /* storage blocked: the day still builds without them */
  }
}

const DIET_STYLE_KEY = "udan.dietstyle.v1";

/** Vegetarian or not, from the Diet tab. Null means she has not chosen yet. */
export function loadDietStyle(): DietStyle | null {
  if (typeof window === "undefined") return null;
  const key = perUser(DIET_STYLE_KEY);
  if (!key) return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === "vegetarian" || raw === "non-vegetarian" ? raw : null;
  } catch {
    return null;
  }
}

export function saveDietStyle(style: DietStyle): void {
  const key = perUser(DIET_STYLE_KEY);
  if (!key) return;
  try {
    window.localStorage.setItem(key, style);
  } catch {
    /* storage blocked: the choice still holds for this visit */
  }
}

/* ------------------------------------------------------- level and voice --- */

const DIFF_KEY = "udan.difficulty.v1";
const LANG_KEY = "udan.lang.v1";

/** This person's training level, or null if they have not picked one. */
export function loadDifficulty(): Difficulty | null {
  if (typeof window === "undefined") return null;
  const key = perUser(DIFF_KEY);
  if (!key) return null;
  try {
    const raw = window.localStorage.getItem(key);
    return isDifficulty(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveDifficulty(d: Difficulty): void {
  const key = perUser(DIFF_KEY);
  if (!key) return;
  try {
    window.localStorage.setItem(key, d);
  } catch {
    /* storage blocked */
  }
}

/** This person's coach language, or null if they have not picked one. */
export function loadLang(): Lang | null {
  if (typeof window === "undefined") return null;
  const key = perUser(LANG_KEY);
  if (!key) return null;
  try {
    const raw = window.localStorage.getItem(key);
    return isLang(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveLang(lang: Lang): void {
  const key = perUser(LANG_KEY);
  if (!key) return;
  try {
    window.localStorage.setItem(key, lang);
  } catch {
    /* storage blocked */
  }
}

/**
 * What is already saved for a name, without touching the person signed in now.
 *
 * The way-in screen uses it: type a different username and the weight and level
 * boxes show what that name saved, or stay empty if the name is new.
 */
export function storedProfileFor(name: string): {
  weightKg: number | null;
  difficulty: Difficulty | null;
} {
  const slug = slugOf(name);
  if (!slug || typeof window === "undefined") return { weightKg: null, difficulty: null };
  try {
    const rawWeight = window.localStorage.getItem(`${WEIGHT_KEY}.${slug}`);
    const n = rawWeight ? Number(rawWeight) : NaN;
    const rawDiff = window.localStorage.getItem(`${DIFF_KEY}.${slug}`);
    return {
      weightKg: Number.isFinite(n) && n >= 25 && n <= 250 ? n : null,
      difficulty: isDifficulty(rawDiff) ? rawDiff : null,
    };
  } catch {
    return { weightKg: null, difficulty: null };
  }
}

/**
 * Settings that used to live on the device now belong to the name using it.
 *
 * One-way and one-time. Whatever this browser saved before the change is copied
 * onto the name signed in at the moment, and the device-wide copy is removed,
 * so the next name to sign in starts clean instead of inheriting it. A name
 * that already has its own value keeps it.
 */
const LEGACY_GLOBALS: { from: string; to: string }[] = [
  { from: MEASURE_KEY, to: MEASURE_KEY },
  { from: DIET_PREFS_KEY, to: DIET_PREFS_KEY },
  { from: DIET_STYLE_KEY, to: DIET_STYLE_KEY },
  { from: DIFF_KEY, to: DIFF_KEY },
  { from: LANG_KEY, to: LANG_KEY },
  // The reminder's own keys live in lib/remind.ts; same treatment.
  { from: "udan.reminder.v1", to: "udan.reminder.v1" },
  { from: "udan.reminder.snooze.v1", to: "udan.reminder.snooze.v1" },
];

export function adoptLegacyProfile(): void {
  if (typeof window === "undefined") return;
  const slug = userSlug();
  if (!slug) return;
  try {
    for (const { from, to } of LEGACY_GLOBALS) {
      const legacy = window.localStorage.getItem(from);
      if (legacy === null) continue;
      const key = `${to}.${slug}`;
      if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, legacy);
      window.localStorage.removeItem(from);
    }
  } catch {
    /* storage blocked */
  }
}
