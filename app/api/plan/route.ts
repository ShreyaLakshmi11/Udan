import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { buildPlan } from "@/lib/coach";
import type { HistoryEntry } from "@/lib/types";
import { DEFAULT_DIFFICULTY, isDifficulty } from "@/lib/difficulty";
import { DEFAULT_LANG, isLang } from "@/lib/lang";
import { clientIp, takeCall } from "@/lib/limits";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * POST /api/plan   { goal, history }
 * Builds today's session. If Sarvam is unreachable (or there is no key yet) it
 * still returns a usable plan from the local catalog, marked source:"fallback".
 */
export async function POST(req: Request) {
  try {
    const limit = takeCall(clientIp(req));
    if (!limit.ok) {
      return NextResponse.json(
        { error: limit.error, detail: limit.detail, status: limit.status },
        { status: limit.status },
      );
    }

    const body = (await req.json()) as {
      goal?: string;
      history?: HistoryEntry[];
      lang?: string;
      difficulty?: string;
    };
    const lang = isLang(body.lang) ? body.lang : DEFAULT_LANG;
    const difficulty = isDifficulty(body.difficulty) ? body.difficulty : DEFAULT_DIFFICULTY;
    const plan = await buildPlan(
      String(body.goal || ""),
      Array.isArray(body.history) ? body.history : [],
      lang,
      difficulty,
    );
    return NextResponse.json({ plan });
  } catch (err) {
    return errorResponse(err);
  }
}
