import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { synthesizeSpeech } from "@/lib/sarvam";
import { DEFAULT_LANG, isLang, langOption, type Lang } from "@/lib/lang";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * GET /api/sample?lang=ta
 *
 * A public listen-to-the-voice link: one fixed sentence per language, spoken by
 * the same Bulbul voice the session uses, returned inline as WAV so opening the
 * URL in a browser just plays it. No name, no session, no history involved.
 *
 * The bytes are cached in module scope per language, so the first play of a
 * language costs one Sarvam call and every play after that is free. That is why
 * this route does not count against the per-IP call limit: a cached clip never
 * reaches Sarvam.
 */
const SAMPLE: Record<Lang, string> = {
  ta: "வணக்கம். நான் உடன், உங்கள் ஜிம் கோச். இன்று என்ன பயிற்சி? சொல்லுங்கள், ஒவ்வொரு செட்டையும் நான் சொல்லி நடத்துகிறேன்.",
  hi: "नमस्ते, मैं उदान हूँ, आपका जिम कोच। आज क्या ट्रेनिंग है? बताइए, हर सेट मैं आपको बोलकर कराऊँगा।",
  te: "నమస్తే, నేను ఉదాన్, మీ జిమ్ కోచ్. ఈరోజు ఏ శిక్షణ? చెప్పండి, ప్రతి సెట్‌ను నేను చెప్పి చేయిస్తాను.",
  kn: "ನಮಸ್ಕಾರ, ನಾನು ಉದಾನ್, ನಿಮ್ಮ ಜಿಮ್ ಕೋಚ್. ಇಂದು ಯಾವ ತರಬೇತಿ? ಹೇಳಿ, ಪ್ರತಿ ಸೆಟ್ ಅನ್ನು ನಾನು ಹೇಳಿ ಮಾಡಿಸುತ್ತೇನೆ.",
  ml: "നമസ്കാരം, ഞാൻ ഉടൻ, നിങ്ങളുടെ ജിം കോച്ച്. ഇന്ന് ഏത് പരിശീലനം? പറയൂ, ഓരോ സെറ്റും ഞാൻ പറഞ്ഞ് ചെയ്യിക്കാം.",
  en: "Hi, I am Udan, your gym coach. What are you training today? Tell me, and I will talk you through every set.",
};

type Clip = { audio: ArrayBuffer; contentType: string };

const clips = new Map<Lang, Clip>();
const pending = new Map<Lang, Promise<Clip>>();

async function clipFor(lang: Lang): Promise<Clip> {
  const cached = clips.get(lang);
  if (cached) return cached;

  // Two reviewers tapping at once should still cost one Sarvam call.
  const inflight = pending.get(lang);
  if (inflight) return inflight;

  const job = (async () => {
    const { audio, contentType } = await synthesizeSpeech(SAMPLE[lang], { lang });
    const clip: Clip = { audio, contentType };
    clips.set(lang, clip);
    return clip;
  })();
  pending.set(lang, job);
  try {
    return await job;
  } finally {
    pending.delete(lang);
  }
}

export async function GET(req: Request) {
  const asked = new URL(req.url).searchParams.get("lang");
  const lang: Lang = isLang(asked) ? asked : DEFAULT_LANG;
  const voice = langOption(lang);

  try {
    const clip = await clipFor(lang);
    return new NextResponse(clip.audio, {
      status: 200,
      headers: {
        "Content-Type": clip.contentType || "audio/wav",
        "Content-Length": String(clip.audio.byteLength),
        // The sentence never changes, so a browser may keep it for a week.
        "Cache-Control": "public, max-age=604800, immutable",
        "Content-Disposition": `inline; filename="udan-sample-${lang}.wav"`,
        // Proof of which language the audio was actually made in.
        "X-Udan-Lang": voice.code,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
