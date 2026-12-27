import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { synthesizeSpeech } from "@/lib/sarvam";
import { DEFAULT_LANG, isLang, langOption } from "@/lib/lang";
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

    // The language is not optional. A missing one used to fall through to the
    // default voice, which is how an English greeting got read out in Hindi.
    const asked = isLang(body.lang) ? body.lang : null;
    if (!asked) {
      console.error(
        `[udan] /api/tts called without a valid language (got ${JSON.stringify(body.lang)}); speaking in ${DEFAULT_LANG}: "${text.slice(0, 60)}"`,
      );
    }
    const lang = asked ?? DEFAULT_LANG;
    const voice = langOption(lang);

    const { audio, contentType } = await synthesizeSpeech(text, {
      pace: typeof body.pace === "number" ? body.pace : undefined,
      lang,
    });

    return new NextResponse(audio, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(audio.byteLength),
        "Cache-Control": "no-store",
        // Lets a test prove which language the audio was actually made in.
        "X-Udan-Lang": voice.code,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
