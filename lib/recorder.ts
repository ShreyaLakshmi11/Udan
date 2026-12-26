/**
 * VoiceRecorder - records one short clip from the mic and stops on its own.
 *
 * Sarvam's REST speech-to-text endpoint takes clips up to 30 seconds, so we
 * record in short chunks: it stops after about a second of silence, and never
 * runs longer than 18 seconds.
 *
 * Two details matter for the upload:
 *  - the container header arrives in the first dataavailable event, so we wait
 *    for it before stopping. A blob with no header is unreadable upstream.
 *  - we hand back the recorder's real mimeType, so the file is named with the
 *    format it actually is (Chrome gives webm, Safari gives mp4).
 */

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return undefined;
}

/** File extension for a recorder mimeType, so the upload is named honestly. */
export function extensionForMime(mime: string): string {
  const m = (mime || "").toLowerCase();
  if (m.includes("mp4") || m.includes("m4a") || m.includes("aac")) return "m4a";
  if (m.includes("ogg") || m.includes("opus")) return "ogg";
  if (m.includes("wav")) return "wav";
  if (m.includes("mpeg")) return "mp3";
  return "webm";
}

export interface Clip {
  blob: Blob | null;
  mime: string;
  /** True when the level crossed the speech threshold at least once. */
  hadSpeech: boolean;
  ms: number;
}

export class VoiceRecorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private raf = 0;
  private startedAt = 0;
  private speechStarted = false;
  private lastVoiceAt = 0;
  private active = false;
  private firstChunk: Promise<void> | null = null;
  private releaseFirstChunk: (() => void) | null = null;

  onLevel?: (level: number) => void;
  onAutoStop?: () => void;

  get isRecording(): boolean {
    return this.active;
  }

  static supported(): boolean {
    return (
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    );
  }

  async start(): Promise<void> {
    if (this.active) return;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    this.stream = stream;
    const mime = pickMime();
    this.recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    this.chunks = [];
    this.speechStarted = false;
    this.active = true;

    // The first chunk carries the container header. Track when it lands.
    this.firstChunk = new Promise<void>((resolve) => {
      this.releaseFirstChunk = resolve;
    });
    const headerTimeout = window.setTimeout(() => this.releaseFirstChunk?.(), 1200);

    this.recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
        this.releaseFirstChunk?.();
      }
    };

    this.recorder.start(200);

    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    const source = this.ctx.createMediaStreamSource(stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.6;
    source.connect(this.analyser);

    this.startedAt = performance.now();
    this.lastVoiceAt = this.startedAt;
    this.raf = requestAnimationFrame(this.tick);

    // Keep the header timeout id so stop() can clear it.
    (this as unknown as { headerTimeout?: number }).headerTimeout = headerTimeout;
  }

  private tick = (): void => {
    if (!this.active || !this.analyser) return;

    const data = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i += 1) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / data.length);
    this.onLevel?.(Math.min(1, rms * 7));

    const now = performance.now();
    if (rms > 0.025) {
      this.speechStarted = true;
      this.lastVoiceAt = now;
    }

    const elapsed = now - this.startedAt;
    const silence = now - this.lastVoiceAt;

    if (elapsed > 18_000) {
      this.onAutoStop?.();
      return;
    }
    if (this.speechStarted && silence > 1_100 && elapsed > 1_200) {
      this.onAutoStop?.();
      return;
    }
    if (!this.speechStarted && elapsed > 3_500) {
      this.onAutoStop?.();
      return;
    }

    this.raf = requestAnimationFrame(this.tick);
  };

  async stop(): Promise<Clip> {
    const mime = this.recorder?.mimeType || "audio/webm";
    const hadSpeech = this.speechStarted;
    const ms = this.active ? Math.round(performance.now() - this.startedAt) : 0;

    if (!this.active) return { blob: null, mime, hadSpeech, ms };

    this.active = false;
    cancelAnimationFrame(this.raf);

    // Wait for the container header before closing the recorder.
    if (this.firstChunk) {
      await Promise.race([
        this.firstChunk,
        new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
      ]);
    }

    const rec = this.recorder;
    const done = new Promise<Blob | null>((resolve) => {
      if (!rec) {
        resolve(null);
        return;
      }
      rec.onstop = () => {
        const type = rec.mimeType || mime || "audio/webm";
        const blob = this.chunks.length ? new Blob(this.chunks, { type }) : null;
        resolve(blob && blob.size > 0 ? blob : null);
      };
      try {
        rec.stop();
      } catch {
        resolve(null);
      }
    });

    const blob = await done;
    this.cleanup();
    return { blob, mime, hadSpeech, ms };
  }

  async cancel(): Promise<void> {
    this.active = false;
    cancelAnimationFrame(this.raf);
    try {
      this.recorder?.stop();
    } catch {
      /* already stopped */
    }
    this.cleanup();
  }

  private cleanup(): void {
    const t = (this as unknown as { headerTimeout?: number }).headerTimeout;
    if (t) window.clearTimeout(t);
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.stream = null;
    this.recorder = null;
    this.chunks = [];
    this.analyser = null;
    this.firstChunk = null;
    this.releaseFirstChunk = null;
    if (this.ctx && this.ctx.state !== "closed") {
      void this.ctx.close();
    }
    this.ctx = null;
    this.onLevel?.(0);
  }
}
