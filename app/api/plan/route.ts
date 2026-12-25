import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { buildPlan } from "@/lib/coach";
import type { HistoryEntry } from "@/lib/types";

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
    const body = (await req.json()) as { goal?: string; history?: HistoryEntry[] };
    const plan = await buildPlan(String(body.goal || ""), Array.isArray(body.history) ? body.history : []);
    return NextResponse.json({ plan });
  } catch (err) {
    return errorResponse(err);
  }
}
