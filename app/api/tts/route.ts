import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { synthesizeSpeech } from "@/lib/sarvam";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * POST /api/tts   { text, pace? }
 * Returns WAV audio bytes. The browser plays them through one <audio> element.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { text?: string; pace?: number };
    const text = (body.text || "").trim();

    if (!text) {
      return NextResponse.json({ error: "No text to speak" }, { status: 400 });
    }

    const { audio, contentType } = await synthesizeSpeech(text, {
      pace: typeof body.pace === "number" ? body.pace : undefined,
    });

    return new NextResponse(audio, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(audio.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
