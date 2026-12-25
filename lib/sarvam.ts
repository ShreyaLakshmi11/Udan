/**
 * ============================================================================
 *  lib/sarvam.ts  -  THE ONLY FILE THAT TALKS TO SARVAM
 * ============================================================================
 *
 * Every Sarvam call in Udan lives here: speech to text, text to speech, and the
 * chat model. If you ever want to swap the speech stack (a different provider,
 * a streaming endpoint, a local model), this is the one file you change.
 *
 * Nothing else in the project calls api.sarvam.ai.
 *
 * The key is read from the server environment only:
 *   SARVAM_API_KEY   (recommended name, used by this project)
 *   SARVAM_KEY       (also accepted, in case your Vercel project already has it)
 *
 * It is never sent to the browser. Only the /api routes import this file.
 */

const BASE_URL = process.env.SARVAM_BASE_URL || "https://api.sarvam.ai";

/** Model choices. Change these strings to change models - nothing else. */
export const MODELS = {
  /** speech to text: saaras:v4 is the current model */
  stt: process.env.SARVAM_STT_MODEL || "saaras:v4",
  /**
   * translate = she speaks Tamil, the transcript comes back in English, which is
   * what the screen shows. Other modes: transcribe (Tamil script), translit
   * (romanised), verbatim, codemix.
   */
  sttMode: process.env.SARVAM_STT_MODE || "translate",
  /** text to speech: bulbul:v3 (37 named voices) */
  tts: process.env.SARVAM_TTS_MODEL || "bulbul:v3",
  /** Tamil female voice. ishita is one of Sarvam's top-rated voices for ta-IN. */
  ttsSpeaker: process.env.SARVAM_TTS_SPEAKER || "ishita",
  /** chat model for the live coaching turn (fast, built for voice) */
  chat: process.env.SARVAM_CHAT_MODEL || "sarvam-105b-conversations",
  /** fallback speech model, tried only if the current one keeps refusing the clip */
  sttLegacy: process.env.SARVAM_STT_LEGACY_MODEL || "saarika:v2",
  /** chat model for building the session plan (the bigger reasoning model) */
  chatPlan: process.env.SARVAM_PLAN_MODEL || "sarvam-105b",
  /** language for both speech directions */
  language: process.env.SARVAM_LANGUAGE || "ta-IN",
};

export function sarvamKey(): string {
  const key = process.env.SARVAM_API_KEY || process.env.SARVAM_KEY || "";
  return key.trim();
}

export function hasSarvamKey(): boolean {
  return sarvamKey().length > 0;
}

export class SarvamError extends Error {
  status: number;
  detail: string;
  constructor(message: string, status = 500, detail = "") {
    super(message);
    this.name = "SarvamError";
    this.status = status;
    this.detail = detail;
  }
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = sarvamKey();
  if (!key) {
    throw new SarvamError(
      "No Sarvam API key on the server. Add SARVAM_API_KEY to .env.local (local) or to the Vercel environment variables (deployed).",
      500,
      "missing_key",
    );
  }
  return { "api-subscription-key": key, ...extra };
}

async function readError(res: Response): Promise<string> {
  try {
    const text = await res.text();
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const err = parsed.error as Record<string, unknown> | string | undefined;
      if (typeof err === "string") return err;
      if (err && typeof err === "object" && typeof err.message === "string") return err.message;
      if (typeof parsed.message === "string") return parsed.message;
      if (typeof parsed.detail === "string") return parsed.detail;
      return text.slice(0, 300);
    } catch {
      return text.slice(0, 300);
    }
  } catch {
    return "unknown error";
  }
}

/* ----------------------------------------------------------------------------
 * 1. SPEECH TO TEXT  (Saaras)
 *    POST /speech-to-text  -  multipart form, max 30 seconds per clip.
 * -------------------------------------------------------------------------- */
interface SttAttempt {
  model: string;
  mode?: string;
  language?: string;
}

/** The order we try. First one is the shipped setting; the rest are the fallbacks. */
function sttAttempts(): SttAttempt[] {
  const list: SttAttempt[] = [
    { model: MODELS.stt, mode: MODELS.sttMode, language: MODELS.language },
    { model: MODELS.stt, mode: "transcribe", language: MODELS.language },
    { model: MODELS.stt, mode: "transcribe", language: undefined },
    { model: MODELS.sttLegacy, mode: "transcribe", language: MODELS.language },
    { model: MODELS.sttLegacy, mode: undefined, language: undefined },
  ];
  // drop duplicates, so we never send the same request twice
  const seen = new Set<string>();
  return list.filter((a) => {
    const key = `${a.model}|${a.mode ?? ""}|${a.language ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** A bad-clip answer. Worth trying again a different way. */
const RETRYABLE = new Set([400, 413, 415, 422, 500, 502, 503]);

async function sttOnce(
  audio: Blob,
  filename: string,
  attempt: SttAttempt,
): Promise<{ transcript: string; language_code: string; model: string; mode: string }> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", attempt.model);
  if (attempt.mode) form.append("mode", attempt.mode);
  if (attempt.language) form.append("language_code", attempt.language);

  const res = await fetch(`${BASE_URL}/speech-to-text`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    throw new SarvamError(
      `Speech to text failed (${res.status})`,
      res.status,
      await readError(res),
    );
  }

  const data = (await res.json()) as { transcript?: string; language_code?: string };
  return {
    transcript: (data.transcript || "").trim(),
    language_code: data.language_code || attempt.language || MODELS.language,
    model: attempt.model,
    mode: attempt.mode || "default",
  };
}

/**
 * Speech to text, with a ladder of fallbacks.
 *
 * A 400 here is almost always about the clip or the request shape, not the key,
 * so before giving up we try the same audio: in transcribe mode instead of
 * translate, then with no language hint, then on the older speech model. The
 * error we finally throw carries Sarvam's own words so the screen can show them.
 */
export async function transcribeAudio(
  audio: Blob,
  filename = "clip.webm",
): Promise<{ transcript: string; language_code: string; model: string; mode: string; tried: string[] }> {
  const attempts = sttAttempts();
  const tried: string[] = [];
  let last: SarvamError | null = null;

  for (const attempt of attempts) {
    try {
      const result = await sttOnce(audio, filename, attempt);
      return { ...result, tried };
    } catch (err) {
      if (!(err instanceof SarvamError)) throw err;
      last = err;
      tried.push(`${attempt.model}/${attempt.mode ?? "default"}/${attempt.language ?? "auto"} -> ${err.status}: ${err.detail}`);
      if (!RETRYABLE.has(err.status)) break; // 401, 402, 429: a different shape will not help
    }
  }

  const status = last?.status ?? 502;
  throw new SarvamError(
    `Speech to text failed (${status})`,
    status,
    `${last?.detail || "no detail from Sarvam"} | tried: ${tried.join(" ; ")}`,
  );
}

/* ----------------------------------------------------------------------------
 * 2. TEXT TO SPEECH  (Bulbul)
 *    POST /text-to-speech  -  JSON in, base64 audio out. Max 2500 characters.
 * -------------------------------------------------------------------------- */
export async function synthesizeSpeech(
  text: string,
  opts: { speaker?: string; pace?: number } = {},
): Promise<{ audio: ArrayBuffer; contentType: string }> {
  const clean = text.trim().slice(0, 2400);
  if (!clean) throw new SarvamError("Nothing to speak", 400, "empty_text");

  const res = await fetch(`${BASE_URL}/text-to-speech`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      text: clean,
      language_code: MODELS.language,
      speaker: opts.speaker || MODELS.ttsSpeaker,
      model: MODELS.tts,
      pace: opts.pace ?? 1.0,
      speech_sample_rate: 22050,
      output_audio_codec: "wav",
      enable_preprocessing: true,
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    throw new SarvamError(`Text to speech failed (${res.status})`, res.status, await readError(res));
  }

  const data = (await res.json()) as { audios?: string[] };
  const b64 = data.audios?.[0];
  if (!b64) throw new SarvamError("Text to speech returned no audio", 502, "no_audio");

  const bytes = Buffer.from(b64, "base64");
  const audio = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return { audio, contentType: "audio/wav" };
}

/* ----------------------------------------------------------------------------
 * 3. CHAT  (Sarvam 105B)
 *    POST /v2/chat/completions  -  OpenAI-shaped. Falls back to /v1.
 * -------------------------------------------------------------------------- */
export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  /** null turns reasoning off on sarvam-105b (faster) */
  reasoningEffort?: "none" | "low" | "medium" | "high" | "max" | null;
  json?: boolean;
  timeoutMs?: number;
}

export async function chat(messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
  const body: Record<string, unknown> = {
    model: opts.model || MODELS.chat,
    messages,
    temperature: opts.temperature ?? 0.6,
    max_tokens: opts.maxTokens ?? 700,
  };
  if (opts.reasoningEffort !== undefined) body.reasoning_effort = opts.reasoningEffort;
  if (opts.json) body.response_format = { type: "json_object" };

  const attempt = async (path: string, payload: Record<string, unknown>) => {
    return fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 40_000),
    });
  };

  let res = await attempt("/v2/chat/completions", body);

  // Some accounts / older routes only serve /v1. Try it once before giving up.
  if (res.status === 404 || res.status === 405) {
    res = await attempt("/v1/chat/completions", body);
  }

  // If the model rejects response_format, retry once without it.
  if (!res.ok && res.status === 400 && body.response_format) {
    const withoutFormat = { ...body };
    delete withoutFormat.response_format;
    res = await attempt("/v2/chat/completions", withoutFormat);
    if (res.status === 404 || res.status === 405) {
      res = await attempt("/v1/chat/completions", withoutFormat);
    }
  }

  if (!res.ok) {
    throw new SarvamError(`Chat failed (${res.status})`, res.status, await readError(res));
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new SarvamError("Chat returned an empty answer", 502, "empty_choice");
  return content;
}

/* ----------------------------------------------------------------------------
 * 4. JSON helper - the models sometimes wrap JSON in ``` fences or add a line
 *    of chat before it. This pulls the object out and parses it.
 * -------------------------------------------------------------------------- */
export function parseJsonLoose<T>(raw: string): T | null {
  if (!raw) return null;
  let text = raw.trim();
  text = text.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();

  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) return null;

  const candidate = text.slice(first, last + 1);
  try {
    return JSON.parse(candidate) as T;
  } catch {
    // last resort: drop trailing commas, which some models still emit
    try {
      return JSON.parse(candidate.replace(/,\s*([}\]])/g, "$1")) as T;
    } catch {
      return null;
    }
  }
}

export async function chatJson<T>(messages: ChatMessage[], opts: ChatOptions = {}): Promise<T> {
  const raw = await chat(messages, { ...opts, json: true });
  const parsed = parseJsonLoose<T>(raw);
  if (!parsed) throw new SarvamError("Model did not return JSON", 502, raw.slice(0, 200));
  return parsed;
}
