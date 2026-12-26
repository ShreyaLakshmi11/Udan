import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { transcribeAudio } from "@/lib/sarvam";
import { DEFAULT_LANG, isLang, type LangMode } from "@/lib/lang";
import { clientIp, takeCall } from "@/lib/limits";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

function filenameFor(type: string): string {
  if (type.includes("mp4") || type.includes("m4a")) return "clip.mp4";
  if (type.includes("ogg")) return "clip.ogg";
  if (type.includes("wav")) return "clip.wav";
  return "clip.webm";
}

/**
 * POST /api/stt
 * multipart form with one field: audio (a Blob from MediaRecorder).
 * Returns { transcript, language_code, language_probability }. Sarvam's REST
 * endpoint takes up to 30 seconds, so the browser records in short chunks.
 * With lang=auto the clip is sent with language_code=unknown and the language
 * comes back in the response.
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

    const form = await req.formData();
    const audio = form.get("audio");

    if (!audio || typeof audio === "string") {
      return NextResponse.json({ error: "No audio in the request" }, { status: 400 });
    }

    const blob = audio as Blob;
    if (blob.size < 1200) {
      return NextResponse.json({ transcript: "", tooShort: true });
    }

    // "auto" is a real Sarvam mode: language_code=unknown, and the response
    // carries the language it heard plus a confidence.
    const rawLang = form.get("lang");
    const lang: LangMode = rawLang === "auto" ? "auto" : isLang(rawLang) ? rawLang : DEFAULT_LANG;
    const result = await transcribeAudio(blob, filenameFor(blob.type || ""), lang);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
