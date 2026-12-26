/**
 * Turn whatever the phone's recorder produced into the one format Sarvam's
 * speech-to-text will accept: 16 kHz, mono, 16-bit PCM WAV.
 *
 * Chrome on Android records webm/opus. iOS Safari records mp4/aac. Sarvam takes
 * neither. The browser can decode both itself, so we decode the clip, downmix it
 * to mono, resample it to 16 kHz through an OfflineAudioContext, and write a WAV
 * by hand. No server, no ffmpeg.
 */

const TARGET_RATE = 16000;
const MAX_SECONDS = 25; // keeps the file small and under the 30s REST limit

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function encodeWavMono16(samples: Float32Array, sampleRate: number): Blob {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export interface ConvertedClip {
  blob: Blob;
  mime: string;
  seconds: number;
  /** false when decoding failed and the original clip is passed through */
  converted: boolean;
}

function AudioCtx(): typeof AudioContext {
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  );
}

function OfflineCtx(): typeof OfflineAudioContext {
  return (
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext
  );
}

/**
 * Decode -> mono -> 16 kHz -> WAV. If anything goes wrong (an unusual codec, a
 * browser that refuses to decode), hand back the original clip so the request is
 * no worse than it was before.
 */
export async function toWav16kMono(input: Blob): Promise<ConvertedClip> {
  const original: ConvertedClip = {
    blob: input,
    mime: input.type || "application/octet-stream",
    seconds: 0,
    converted: false,
  };

  try {
    const bytes = await input.arrayBuffer();

    const DecoderCtor = AudioCtx();
    const decoder = new DecoderCtor();
    let decoded: AudioBuffer;
    try {
      // decodeAudioData detaches the buffer it is given, so pass a copy.
      decoded = await decoder.decodeAudioData(bytes.slice(0));
    } finally {
      void decoder.close();
    }

    const seconds = Math.min(decoded.duration, MAX_SECONDS);
    if (!Number.isFinite(seconds) || seconds <= 0) return original;

    const frames = Math.max(1, Math.round(seconds * TARGET_RATE));
    const Offline = OfflineCtx();
    const offline = new Offline(1, frames, TARGET_RATE);

    const source = offline.createBufferSource();
    source.buffer = decoded;
    // A stereo source into a 1-channel destination is downmixed by the Web Audio
    // channel mixer, which is exactly the mono mix we want.
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    const wav = encodeWavMono16(rendered.getChannelData(0), TARGET_RATE);

    return { blob: wav, mime: "audio/wav", seconds, converted: true };
  } catch {
    return original;
  }
}
