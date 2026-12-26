"use client";

/**
 * AlwaysListener - the pocket-free trainer.
 *
 * One microphone stream for the whole session, opened once when the session
 * starts. A level gate watches it continuously and only records when someone
 * is actually talking, so silence never costs a Sarvam call and she never has
 * to touch the phone.
 *
 * Why one stream and one AudioContext: Android Chrome allows only a handful of
 * live AudioContexts per page, and opening a fresh mic for every turn is both
 * slow and the usual reason a "continuous" listen loop dies after a few turns.
 *
 * If the phone locks or the tab goes to the background, the browser suspends the
 * audio context. We try to resume on return; if the browser refuses without a
 * gesture we say so, and one tap is enough.
 */

export interface Clip {
  blob: Blob | null;
  mime: string;
  ms: number;
  hadSpeech: boolean;
}

export type ListenState = "idle" | "listening" | "hearing" | "paused" | "error";

const SPEECH_ON = 0.022;
const SPEECH_OFF = 0.014;
const SILENCE_MS = 1_100;
const MAX_MS = 18_000;
const MIN_MS = 400;

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return undefined;
}

export class AlwaysListener {
  onLevel?: (level: number) => void;
  onState?: (state: ListenState, reason?: string) => void;
  onClip?: (clip: Clip) => void;
  onError?: (message: string) => void;

  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private raf = 0;

  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private firstChunk: Promise<void> | null = null;
  private releaseFirstChunk: (() => void) | null = null;

  private capturing = false;
  private forced = false;
  private speechStarted = false;
  private startedAt = 0;
  private lastVoiceAt = 0;
  private opened = false;
  private paused = false;

  static supported(): boolean {
    return (
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    );
  }

  get isOpen(): boolean {
    return this.opened;
  }

  get isCapturing(): boolean {
    return this.capturing;
  }

  /** Opens the mic once. Safe to call again; it will not open a second stream. */
  async open(): Promise<void> {
    if (this.opened) {
      await this.resumeIfSuspended();
      return;
    }
    if (!AlwaysListener.supported()) {
      this.onState?.("error", "no-mic");
      this.onError?.("This browser can't use the mic. Open it in Chrome.");
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.stream = stream;

    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    this.ctx = ctx;
    if (ctx.state !== "running") await ctx.resume().catch(() => undefined);

    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.55;
    source.connect(analyser);
    this.source = source;
    this.analyser = analyser;

    ctx.onstatechange = () => {
      if (!this.opened) return;
      if (ctx.state === "suspended") {
        this.paused = true;
        this.onState?.("paused", "suspended");
      }
    };
    document.addEventListener("visibilitychange", this.onVisibility);

    this.opened = true;
    // A context that never started (no user gesture, or the phone locked while we
    // were opening) would otherwise sit there looking like it is listening while
    // hearing nothing. Say so instead.
    this.paused = ctx.state !== "running";
    this.onState?.(this.paused ? "paused" : "listening", this.paused ? "needs-tap" : undefined);
    this.raf = requestAnimationFrame(this.loop);
  }

  private onVisibility = (): void => {
    if (document.visibilityState !== "visible") return;
    void this.resumeIfSuspended();
  };

  /** One tap is enough after the browser suspended us. */
  async resumeIfSuspended(): Promise<void> {
    if (!this.ctx) return;
    if (this.ctx.state === "running") {
      if (this.paused) {
        this.paused = false;
        this.onState?.("listening");
      }
      return;
    }
    try {
      await this.ctx.resume();
      this.paused = false;
      this.onState?.("listening");
    } catch {
      this.paused = true;
      this.onState?.("paused", "needs-tap");
    }
  }

  /** Manual tap: start a capture right now even if the gate has not opened yet. */
  forceCapture(): void {
    if (!this.opened || this.capturing) return;
    this.forced = true;
    this.beginCapture();
  }

  /** Manual tap while hearing: send what we have without waiting for silence. */
  flush(): void {
    if (!this.capturing) {
      this.forceCapture();
      return;
    }
    this.lastVoiceAt = performance.now() - SILENCE_MS - 1;
  }

  private beginCapture(): void {
    if (!this.stream || this.capturing) return;
    const mime = pickMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    } catch {
      this.onError?.("The mic could not start recording. Tap the mic to try again.");
      this.onState?.("error", "recorder");
      return;
    }

    this.recorder = rec;
    this.chunks = [];
    this.speechStarted = this.forced;
    this.startedAt = performance.now();
    this.lastVoiceAt = this.startedAt;
    this.capturing = true;

    this.firstChunk = new Promise<void>((resolve) => {
      this.releaseFirstChunk = resolve;
    });
    window.setTimeout(() => this.releaseFirstChunk?.(), 1_200);

    rec.ondataavailable = (e: BlobEvent) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
        this.releaseFirstChunk?.();
      }
    };

    try {
      rec.start(200);
    } catch {
      this.capturing = false;
      this.recorder = null;
      return;
    }
    this.onState?.("hearing");
  }

  private async endCapture(): Promise<void> {
    if (!this.capturing) return;
    this.capturing = false;
    const rec = this.recorder;
    const hadSpeech = this.speechStarted;
    const ms = Math.round(performance.now() - this.startedAt);
    const fallbackMime = rec?.mimeType || "audio/webm";

    if (this.firstChunk) {
      await Promise.race([
        this.firstChunk,
        new Promise<void>((resolve) => window.setTimeout(resolve, 1_200)),
      ]);
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      if (!rec) return resolve(null);
      rec.onstop = () => {
        const type = rec.mimeType || fallbackMime;
        const out = this.chunks.length ? new Blob(this.chunks, { type }) : null;
        resolve(out && out.size > 0 ? out : null);
      };
      try {
        rec.stop();
      } catch {
        resolve(null);
      }
    });

    this.recorder = null;
    this.chunks = [];
    this.firstChunk = null;
    this.releaseFirstChunk = null;
    this.forced = false;
    if (this.opened && !this.paused) this.onState?.("listening");

    this.onClip?.({ blob, mime: fallbackMime, ms, hadSpeech });
  }

  private loop = (): void => {
    if (!this.opened || !this.analyser) return;

    const data = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i += 1) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / data.length);
    const level = Math.min(1, rms * 7);
    this.onLevel?.(level);

    const now = performance.now();

    // Watch the context itself: a phone that suspends audio must not look like a
    // working mic.
    if (this.ctx) {
      if (this.ctx.state !== "running" && !this.paused) {
        this.paused = true;
        this.onState?.("paused", "suspended");
      } else if (this.ctx.state === "running" && this.paused) {
        this.paused = false;
        this.onState?.("listening");
      }
    }

    if (!this.paused) {
      if (rms > SPEECH_ON) {
        this.lastVoiceAt = now;
        if (!this.capturing) {
          this.speechStarted = true;
          this.beginCapture();
        }
      } else if (this.capturing && rms > SPEECH_OFF) {
        this.lastVoiceAt = now;
      }

      if (this.capturing) {
        const silence = now - this.lastVoiceAt;
        const elapsed = now - this.startedAt;
        const spoken = this.speechStarted && silence > SILENCE_MS && elapsed > MIN_MS;
        const tooLong = elapsed > MAX_MS;
        const forcedQuiet = this.forced && silence > 3_500;
        if (spoken || tooLong || forcedQuiet) void this.endCapture();
      }
    }

    this.raf = requestAnimationFrame(this.loop);
  };

  async close(): Promise<void> {
    this.opened = false;
    cancelAnimationFrame(this.raf);
    document.removeEventListener("visibilitychange", this.onVisibility);
    if (this.capturing) {
      this.capturing = false;
      try {
        this.recorder?.stop();
      } catch {
        /* already stopped */
      }
    }
    this.recorder = null;
    this.chunks = [];
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    try {
      this.source?.disconnect();
    } catch {
      /* ignore */
    }
    this.source = null;
    this.analyser = null;
    if (this.ctx && this.ctx.state !== "closed") {
      try {
        await this.ctx.close();
      } catch {
        /* ignore */
      }
    }
    this.ctx = null;
    this.onLevel?.(0);
    this.onState?.("idle");
  }
}
