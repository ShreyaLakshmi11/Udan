import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { transcribeAudio } from "@/lib/sarvam";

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
 * Returns { transcript }. Sarvam's REST endpoint takes up to 30 seconds, so the
 * browser records in short chunks.
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const audio = form.get("audio");

    if (!audio || typeof audio === "string") {
      return NextResponse.json({ error: "No audio in the request" }, { status: 400 });
    }

    const blob = audio as Blob;
    if (blob.size < 1200) {
      return NextResponse.json({ transcript: "", tooShort: true });
    }

    const result = await transcribeAudio(blob, filenameFor(blob.type || ""));
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
