import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { coachTurn, quickAction } from "@/lib/coach";
import type { SessionState } from "@/lib/types";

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
    const body = (await req.json()) as {
      state?: SessionState;
      said?: string;
      history?: { said: string; reply: string }[];
      action?: "skip" | "finish";
    };

    const state = body.state;
    if (!state || !state.plan || !Array.isArray(state.plan.blocks) || state.plan.blocks.length === 0) {
      return NextResponse.json({ error: "Missing session state" }, { status: 400 });
    }

    if (body.action === "skip" || body.action === "finish") {
      return NextResponse.json(quickAction(state, body.action));
    }

    const result = await coachTurn({
      state,
      said: String(body.said || "").slice(0, 600),
      history: Array.isArray(body.history) ? body.history.slice(-6) : [],
    });

    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
