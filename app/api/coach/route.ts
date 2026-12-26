import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { coachTurn, quickAction } from "@/lib/coach";
import type { SessionState } from "@/lib/types";
import { DEFAULT_LANG, isLang } from "@/lib/lang";
import { clientIp, takeCall } from "@/lib/limits";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * POST /api/coach   { state, said, history }
 * One coaching turn: what she said in, the Tamil reply and the new session
 * state out. The server owns the state machine, so the session cannot get
 * corrupted by a model that misreads the room.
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
      state?: SessionState;
      said?: string;
      history?: { said: string; reply: string }[];
      action?: "skip" | "finish";
      lang?: string;
      timerLeft?: number;
      restLeft?: number;
    };

    const state = body.state;
    if (!state || !state.plan || !Array.isArray(state.plan.blocks) || state.plan.blocks.length === 0) {
      return NextResponse.json({ error: "Missing session state" }, { status: 400 });
    }

    const lang = isLang(body.lang) ? body.lang : DEFAULT_LANG;

    if (body.action === "skip" || body.action === "finish") {
      return NextResponse.json(quickAction(state, body.action, lang));
    }

    const result = await coachTurn({
      state,
      said: String(body.said || "").slice(0, 600),
      history: Array.isArray(body.history) ? body.history.slice(-6) : [],
      lang,
      timerLeft: Number(body.timerLeft) || 0,
      restLeft: Number(body.restLeft) || 0,
    });

    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
