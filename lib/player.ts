/**
 * The voice out. One <audio> element for the whole session, so the browser
 * keeps its "this page may play sound" permission after the first tap.
 */

import type { Lang } from "./lang";

const cache = new Map<string, string>();
/** Prefetches that are already in flight, so a burst of the same line is one call. */
const inFlight = new Set<string>();

let element: HTMLAudioElement | null = null;

/** A 0.1s silent WAV. Playing it on the first tap unlocks audio on iOS. */
const SILENT_WAV =
  "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";

/** A 70ms two-tone tick: the "I heard you" the coach makes before it thinks. */
const ACK_WAV =
  "data:audio/wav;base64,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";

let ackEl: HTMLAudioElement | null = null;

/** Fires the instant a clip ends, so the turn never starts with dead air. */
export function ack(): void {
  if (!ackEl) {
    ackEl = new Audio(ACK_WAV);
    ackEl.setAttribute("playsinline", "true");
    ackEl.volume = 0.5;
  }
  try {
    ackEl.currentTime = 0;
    void ackEl.play().catch(() => undefined);
  } catch {
    /* silent: the tick is a nicety */
  }
}

/** True when the audio for this exact line is already in memory. */
export function hasAudio(text: string, lang = "ta"): boolean {
  return cache.has(`${lang}:${text.trim()}`);
}

function audioEl(): HTMLAudioElement {
  if (!element) {
    element = new Audio();
    element.preload = "auto";
    element.setAttribute("playsinline", "true");
  }
  return element;
}

/**
 * Unlocking uses its own element. It used to share the speaking element, which
 * meant the silent blip and the first real line fought over the same <audio>:
 * the greeting was cut off and the turn then waited on an "ended" that never
 * came.
 */
export async function unlockAudio(): Promise<void> {
  try {
    const el = new Audio(SILENT_WAV);
    el.setAttribute("playsinline", "true");
    el.volume = 0.01;
    await el.play();
    el.pause();
  } catch {
    /* the user can still tap the speaker button */
  }
}

/**
 * Whoever is waiting on speak() right now. Stopping the coach has to resolve
 * that promise, or the turn stays "speaking" and her interruption is ignored
 * until the watchdog gives up 30 seconds later.
 */
let stopActive: (() => void) | null = null;

export function stopSpeaking(): void {
  const stop = stopActive;
  stopActive = null;
  if (stop) stop();
  if (!element) return;
  try {
    element.pause();
    element.currentTime = 0;
  } catch {
    /* nothing playing */
  }
}

async function fetchAudio(text: string, lang: Lang): Promise<string> {
  if (!lang) {
    // Loud on purpose: this is the class of bug that spoke an English line in Hindi.
    console.error("[udan] TTS requested with no language:", text.slice(0, 60));
  }
  const key = `${lang}:${text}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const res = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, lang }),
  });

  if (!res.ok) {
    let message = "Voice failed";
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      /* non-json error */
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  cache.set(key, url);

  if (cache.size > 40) {
    const oldest = cache.keys().next().value as string | undefined;
    if (oldest) {
      const old = cache.get(oldest);
      if (old) URL.revokeObjectURL(old);
      cache.delete(oldest);
    }
  }
  return url;
}

/** Last-resort voice: the browser's own speech engine, used only if Sarvam fails. */
const BCP47: Record<string, string> = {
  ta: "ta-IN",
  hi: "hi-IN",
  te: "te-IN",
  kn: "kn-IN",
  ml: "ml-IN",
  en: "en-IN",
};

function browserSpeak(text: string, lang: string): Promise<void> {
  return new Promise((resolve) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth) {
      resolve();
      return;
    }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = BCP47[lang] ?? "en-IN";
      u.rate = 1.05;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      synth.speak(u);
      // The device voice can stall silently; never hold the session for it.
      window.setTimeout(resolve, Math.min(20_000, 2_000 + text.length * 120));
    } catch {
      resolve();
    }
  });
}

/** Speaks the text and resolves when the audio has finished playing. */
export async function speak(text: string, lang: Lang): Promise<void> {
  const clean = text.trim();
  if (!clean) return;

  let url: string;
  try {
    url = await fetchAudio(clean, lang);
  } catch {
    // Sarvam is unreachable or out of credit: say it with the device voice
    // rather than leaving her mid-set in silence.
    await browserSpeak(clean, lang);
    return;
  }
  const el = audioEl();
  el.src = url;
  el.volume = 1;

  // Roughly 12 characters a second of Tamil speech, plus a generous buffer.
  // If the browser never fires "ended" (a stalled sink, a lost tab), the
  // hands-free loop must not hang waiting for it.
  const watchdogMs = Math.min(30_000, 3_000 + clean.length * 130);

  await new Promise<void>((resolve, reject) => {
    let timer: number | undefined;

    /** Give up on a line after `ms`. The mic is muted the whole time. */
    const arm = (ms: number) => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        cleanup();
        try {
          el.pause();
        } catch {
          /* nothing to pause */
        }
        resolve();
      }, ms);
    };

    const cleanup = () => {
      el.removeEventListener("ended", onEnd);
      el.removeEventListener("error", onError);
      el.removeEventListener("loadedmetadata", onMeta);
      if (timer) window.clearTimeout(timer);
      if (stopActive === stop) stopActive = null;
    };
    const onEnd = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Audio playback failed"));
    };
    /**
     * Once the length is known, hold the turn for the real length of the audio
     * and not a character estimate: a stalled "ended" event used to keep the
     * mic muted for seconds after the coach had finished talking.
     */
    const onMeta = () => {
      const d = el.duration;
      if (Number.isFinite(d) && d > 0) arm(d * 1000 + 1_200);
    };

    el.addEventListener("ended", onEnd);
    el.addEventListener("error", onError);
    el.addEventListener("loadedmetadata", onMeta);
    if (Number.isFinite(el.duration) && el.duration > 0) arm(el.duration * 1000 + 1_200);
    else arm(watchdogMs);
    const stop = () => {
      cleanup();
      resolve();
    };
    stopActive = stop;
    el.play().catch((err) => {
      cleanup();
      reject(err instanceof Error ? err : new Error("Audio was blocked"));
    });
  });
}

/** Speaks without waiting, for prefetch-style use. */
export function prefetch(text: string, lang: Lang): void {
  const clean = text.trim();
  const key = `${lang}:${clean}`;
  if (!clean || cache.has(key) || inFlight.has(key)) return;
  inFlight.add(key);
  void fetchAudio(clean, lang)
    .catch(() => undefined)
    .finally(() => inFlight.delete(key));
}
