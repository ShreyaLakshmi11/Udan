/**
 * The voice out. One <audio> element for the whole session, so the browser
 * keeps its "this page may play sound" permission after the first tap.
 */

const cache = new Map<string, string>();

let element: HTMLAudioElement | null = null;

/** A 0.1s silent WAV. Playing it on the first tap unlocks audio on iOS. */
const SILENT_WAV =
  "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";

function audioEl(): HTMLAudioElement {
  if (!element) {
    element = new Audio();
    element.preload = "auto";
    element.setAttribute("playsinline", "true");
  }
  return element;
}

export async function unlockAudio(): Promise<void> {
  const el = audioEl();
  try {
    el.src = SILENT_WAV;
    el.volume = 0.01;
    await el.play();
    el.pause();
    el.volume = 1;
  } catch {
    /* the user can still tap the speaker button */
  }
}

export function stopSpeaking(): void {
  if (!element) return;
  element.pause();
  element.currentTime = 0;
}

async function fetchAudio(text: string, lang: string): Promise<string> {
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

/** Speaks the text and resolves when the audio has finished playing. */
export async function speak(text: string, lang = "ta"): Promise<void> {
  const clean = text.trim();
  if (!clean) return;

  const url = await fetchAudio(clean, lang);
  const el = audioEl();
  el.src = url;
  el.volume = 1;

  // Roughly 12 characters a second of Tamil speech, plus a generous buffer.
  // If the browser never fires "ended" (a stalled sink, a lost tab), the
  // hands-free loop must not hang waiting for it.
  const watchdogMs = Math.min(30_000, 3_000 + clean.length * 130);

  await new Promise<void>((resolve, reject) => {
    let timer: number | undefined;
    const cleanup = () => {
      el.removeEventListener("ended", onEnd);
      el.removeEventListener("error", onError);
      if (timer) window.clearTimeout(timer);
    };
    const onEnd = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Audio playback failed"));
    };
    el.addEventListener("ended", onEnd);
    el.addEventListener("error", onError);
    timer = window.setTimeout(() => {
      cleanup();
      try {
        el.pause();
      } catch {
        /* nothing to pause */
      }
      resolve();
    }, watchdogMs);
    el.play().catch((err) => {
      cleanup();
      reject(err instanceof Error ? err : new Error("Audio was blocked"));
    });
  });
}

/** Speaks without waiting, for prefetch-style use. */
export function prefetch(text: string, lang = "ta"): void {
  const clean = text.trim();
  if (!clean || cache.has(`${lang}:${clean}`)) return;
  void fetchAudio(clean, lang).catch(() => undefined);
}
