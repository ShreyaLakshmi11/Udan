import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { DEFAULT_DIFFICULTY, isDifficulty } from "@/lib/difficulty";
import { buildDietDay, cacheKey, cachedDietDay, rememberDietDay, resolveDietStyle, type TrainingType } from "@/lib/diet";
import { clientIp, takeCall } from "@/lib/limits";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const TYPES: TrainingType[] = ["push", "pull", "legs", "core", "cardio", "full", "rest"];

/**
 * POST /api/diet   { type, difficulty, prefs, weightKg, style }
 * One day of eating that follows the training. Cached per day, type and
 * preference set, so switching tabs costs nothing.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      type?: string;
      difficulty?: string;
      prefs?: string[];
      weightKg?: unknown;
      style?: unknown;
    };

    const type = TYPES.includes(body.type as TrainingType) ? (body.type as TrainingType) : "rest";
    const difficulty = isDifficulty(body.difficulty) ? body.difficulty : DEFAULT_DIFFICULTY;
    const prefs = Array.isArray(body.prefs)
      ? body.prefs.filter((p) => typeof p === "string").slice(0, 4).map((p) => p.slice(0, 60))
      : [];
    // Her weight, if she gave one. Anything outside a human range is ignored
    // rather than trusted, so a typo cannot produce a 4000 kcal day.
    const rawWeight = Number(body.weightKg);
    const weightKg = Number.isFinite(rawWeight) && rawWeight >= 25 && rawWeight <= 250 ? Math.round(rawWeight * 10) / 10 : null;

    // Vegetarian or not. Anything else falls back to what the preferences say,
    // so an old client that never sends a style still gets a coherent day.
    const style = resolveDietStyle(body.style, prefs);

    const key = cacheKey(type, difficulty, prefs, weightKg, style);
    const hit = cachedDietDay(key);
    if (hit) {
      return NextResponse.json({ day: hit, cached: true });
    }

    const limit = takeCall(clientIp(req));
    if (!limit.ok) {
      return NextResponse.json({ error: limit.error, detail: limit.detail, status: limit.status }, { status: limit.status });
    }

    const day = await buildDietDay({ type, difficulty, prefs, weightKg, style });
    rememberDietDay(key, day);
    return NextResponse.json({ day, cached: false });
  } catch (err) {
    return errorResponse(err);
  }
}
