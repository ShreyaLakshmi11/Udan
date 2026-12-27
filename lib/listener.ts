"use client";

/**
 * AlwaysListener - the pocket-free trainer.
 *
 * One microphone stream for the whole session, opened once from the tap that
 * starts the session (so the permission prompt is tied to a real gesture, which
 * is what iOS requires). A level gate watches it continuously and only records
 * when someone is actually talking, so silence never costs a Sarvam call and she
 * never has to touch the phone.
 *
 * Three things here exist because a short word like "ready" used to get missed:
 *
 *  - The gate is adaptive. A fixed threshold is either deaf on a quiet phone or
 *    triggers on a fan. We track the room's noise floor and open the gate at a
 *    multiple of it, so a soft voice still crosses.
 *  - A clip is never shorter than MIN_CAPTURE_MS once speech has started, so the
 *    tail of a one-word answer is not cut off by the silence timer.
 *  - open() waits for the stream to actually produce samples before it reports
 *    "listening", so the first capture cannot start on a dead track.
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
  /** The loudest level in the clip, 0..1. Shown on the meter, never sent. */
  peak: number;
}

export type ListenState = "idle" | "warming" | "listening" | "hearing" | "paused" | "error";

/** What the on-screen meter needs to be honest. */
export interface MeterInfo {
  /** 0..1, already smoothed. */
  level: number;
  /** The gate's current opening level, 0..1. */
  threshold: number;
  /** True when the gate is open right now. */
  hearing: boolean;
  /** True when the mic is open and the context is running. */
  live: boolean;
  /** True when the mic is open but has produced no samples at all. */
  silent: boolean;
}

// How long a pause ends the utterance. A second was polite; it also put a full
// second of dead air in front of every command. Half a second still leaves room
// for a breath in the middle of a sentence and answers twice as fast.
const SILENCE_MS = 550;
const MAX_MS = 18_000;
/** Once speech starts, keep recording at least this long: "ready" is one word. */
const MIN_CAPTURE_MS = 850;
/** Absolute floor for the gate, so a silent room does not trigger on noise. */
const GATE_MIN = 0.011;
const GATE_MAX = 0.055;

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return undefined;
}

export class AlwaysListener {
  onLevel?: (info: MeterInfo) => void;
  onState?: (state: ListenState, reason?: string) => void;
  onClip?: (clip: Clip) => void;
  onError?: (message: string) => void;
  /** She talked over the coach: stop it and take her turn. */
  onBarge?: () => void;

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
  private peak = 0;
  private opened = false;
  private paused = false;
  private silent = false;
  private muted = false;
  private bargeFrames = 0;

  /** Slow average of the room, the gate's reference. */
  private floor = 0;
  private level = 0;
  private lastHeardAt = 0;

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

  /**
   * Half duplex. While the coach is speaking the gate stays shut, so the mic
   * never transcribes the speaker it is sitting next to. The stream itself is
   * never closed: reopening it is what costs a tap on a phone.
   */
  setMuted(next: boolean): void {
    this.muted = next;
    this.bargeFrames = 0;
    if (next && this.capturing) void this.endCapture();
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get gate(): number {
    const adaptive = this.floor > 0 ? this.floor * 2.4 : GATE_MIN;
    return Math.min(GATE_MAX, Math.max(GATE_MIN, adaptive));
  }

  /** Opens the mic once, from a user gesture. Safe to call again. */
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

    this.onState?.("warming");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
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
    this.paused = ctx.state !== "running";

    // Warm-up: wait for real samples before we claim to be listening. A track
    // that has not started yet reads as a perfectly flat signal, which used to
    // look identical to a working mic in a quiet room.
    const live = await this.waitForSamples(900);
    this.silent = !live;

    this.onState?.(this.paused ? "paused" : "listening", this.paused ? "needs-tap" : undefined);
    this.raf = requestAnimationFrame(this.loop);
  }

  /** Resolves true once the analyser produces anything other than silence. */
  private waitForSamples(timeoutMs: number): Promise<boolean> {
    return new Promise((resolve) => {
      const started = performance.now();
      const probe = () => {
        const analyser = this.analyser;
        if (!analyser || this.paused) return resolve(false);
        const data = new Uint8Array(analyser.fftSize);
        analyser.getByteTimeDomainData(data);
        let min = 255;
        let max = 0;
        for (let i = 0; i < data.length; i += 1) {
          if (data[i] < min) min = data[i];
          if (data[i] > max) max = data[i];
        }
        if (max - min > 1) return resolve(true);
        if (performance.now() - started > timeoutMs) return resolve(false);
        window.setTimeout(probe, 80);
      };
      probe();
    });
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
    this.beginCapture(false);
  }

  /** Manual tap while hearing: send what we have without waiting for silence. */
  flush(): void {
    if (!this.capturing) {
      this.forceCapture();
      return;
    }
    this.lastVoiceAt = performance.now() - SILENCE_MS - 1;
  }

  private beginCapture(hasSpeech: boolean): void {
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
    this.speechStarted = hasSpeech;
    this.startedAt = performance.now();
    this.lastVoiceAt = this.startedAt;
    this.peak = 0;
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
    const peak = this.peak;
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

    this.onClip?.({ blob, mime: fallbackMime, ms, hadSpeech, peak });
  }

  private loop = (): void => {
    if (!this.opened || !this.analyser) return;
    try {
      this.tick();
    } catch {
      // One bad frame must not kill the loop: a dead meter is worse than a skip.
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private tick(): void {
    const analyser = this.analyser;
    if (!analyser) return;
    const data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i += 1) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / data.length);

    // Fast attack, slow release, so the meter moves like a voice and not like a
    // seizure. The gate itself uses the raw value.
    this.level = rms > this.level ? this.level * 0.35 + rms * 0.65 : this.level * 0.88 + rms * 0.12;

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

    // The room, measured only while nobody is talking, so her own voice never
    // raises the gate that is waiting for it.
    if (!this.capturing && !this.paused) {
      this.floor = this.floor === 0 ? rms : this.floor * 0.94 + rms * 0.06;
      this.floor = Math.min(0.06, Math.max(0.0015, this.floor));
      if (rms > GATE_MIN * 0.6) this.silent = false;
    }

    const gate = this.gate;
    const open = rms > gate;
    const sustained = rms > gate * 0.55;
    if (open) this.lastHeardAt = now;

    if (!this.paused) {
      if (this.muted) {
        // Half duplex: the coach is talking. Nothing here becomes a turn. A
        // voice loud enough to beat the echo of its own speaker, and to hold
        // that level for a moment, is her interrupting rather than the speaker.
        if (open && rms > gate * 1.7 && rms > 0.03) {
          this.bargeFrames += 1;
          if (this.bargeFrames >= 5) {
            this.bargeFrames = 0;
            this.onBarge?.();
          }
        } else {
          this.bargeFrames = 0;
        }
      } else {
        if (open) {
          this.lastVoiceAt = now;
          if (this.capturing) {
            // A capture can outlive the sound that started it: a second word, a
            // louder syllable. It still counts as speech.
            this.speechStarted = true;
          } else {
            this.beginCapture(true);
          }
        } else if (this.capturing && sustained) {
          this.lastVoiceAt = now;
        }

        if (this.capturing) {
          if (rms > this.peak) this.peak = rms;
          const silence = now - this.lastVoiceAt;
          const elapsed = now - this.startedAt;
          const spoken = this.speechStarted && silence > SILENCE_MS && elapsed > MIN_CAPTURE_MS;
          const tooLong = elapsed > MAX_MS;
          const forcedQuiet = this.forced && silence > 3_500;
          if (spoken || tooLong || forcedQuiet) void this.endCapture();
        }
      }
    }

    this.onLevel?.({
      level: Math.min(1, this.level * 7),
      threshold: Math.min(1, gate * 7),
      hearing: now - this.lastHeardAt < 400,
      live: this.opened && !this.paused,
      silent: this.silent,
    });
  }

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
    this.level = 0;
    this.floor = 0;
    this.onLevel?.({ level: 0, threshold: 0.08, hearing: false, live: false, silent: false });
    this.onState?.("idle");
  }
}
