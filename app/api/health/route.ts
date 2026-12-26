import { NextResponse } from "next/server";
import { hasSarvamKey, MODELS } from "@/lib/sarvam";
import { limitStatus } from "@/lib/limits";
import { dbConfigured, dbSource } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * The setup screen calls this on load. It tells the UI whether the server can
 * see a Sarvam key, so a missing key shows up as a clear banner instead of a
 * mysterious failure on the first sentence she says. `db` says whether session
 * history has somewhere to go; nothing on screen depends on it.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    keyConfigured: hasSarvamKey(),
    limits: limitStatus(),
    db: { configured: dbConfigured(), source: dbSource() },
    models: {
      stt: MODELS.stt,
      tts: MODELS.tts,
      ttsSpeaker: MODELS.ttsSpeaker,
      chat: MODELS.chat,
      chatPlan: MODELS.chatPlan,
      language: MODELS.language,
    },
  });
}
