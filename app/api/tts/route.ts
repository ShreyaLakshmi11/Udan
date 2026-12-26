import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { synthesizeSpeech } from "@/lib/sarvam";
import { DEFAULT_LANG, isLang } from "@/lib/lang";
import { clientIp, takeCall } from "@/lib/limits";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * POST /api/tts   { text, pace? }
 * Returns WAV audio bytes. The browser plays them through one <audio> element.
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

    const body = (await req.json()) as { text?: string; pace?: number; lang?: string };
    const text = (body.text || "").trim();

    if (!text) {
      return NextResponse.json({ error: "No text to speak" }, { status: 400 });
    }

    const { audio, contentType } = await synthesizeSpeech(text, {
      pace: typeof body.pace === "number" ? body.pace : undefined,
      lang: isLang(body.lang) ? body.lang : DEFAULT_LANG,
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
