/**
 * Hear the coach before you commit to a voice.
 *
 *   npm run voices
 *
 * Writes one WAV per speaker into ./voice-samples/ using the three lines a
 * workout actually says. Play them, pick the one that sounds like a person
 * coaching you, then set it once:
 *
 *   SARVAM_TTS_SPEAKER=kavitha      (in .env.local, and in Vercel)
 *
 * It reads SARVAM_API_KEY (or SARVAM_KEY) from .env.local or the environment.
 * Nothing here runs in the app.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const SPEAKERS = ["ishita", "kavitha", "shruti", "suhani", "roopa", "rupali", "priya", "tanya"];
const LINES = [
  "60 kilos, 8 reps. Logged.",
  "Half rep. Go deeper.",
  "Rest. 90 seconds.",
];

async function key() {
  if (process.env.SARVAM_API_KEY) return process.env.SARVAM_API_KEY;
  if (process.env.SARVAM_KEY) return process.env.SARVAM_KEY;
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    const text = await readFile(file, "utf8");
    const m = text.match(/^\s*(?:SARVAM_API_KEY|SARVAM_KEY)\s*=\s*"?([^"\n]+)"?\s*$/m);
    if (m) return m[1].trim();
  }
  return "";
}

const apiKey = await key();
if (!apiKey) {
  console.error("No Sarvam key found. Put SARVAM_API_KEY=... in .env.local first.");
  process.exit(1);
}

await mkdir("voice-samples", { recursive: true });

for (const speaker of SPEAKERS) {
  for (const [i, text] of LINES.entries()) {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: "en-IN",
        speaker,
        model: "bulbul:v3",
        pace: 1.08,
        temperature: 0.5,
        speech_sample_rate: 22050,
        output_audio_codec: "wav",
        enable_preprocessing: true,
      }),
    });
    if (!res.ok) {
      console.error(`${speaker}: ${res.status} ${(await res.text()).slice(0, 120)}`);
      break;
    }
    const data = await res.json();
    const b64 = data.audios?.[0];
    if (!b64) {
      console.error(`${speaker}: no audio back`);
      break;
    }
    const name = `voice-samples/${speaker}-${i + 1}.wav`;
    await writeFile(name, Buffer.from(b64, "base64"));
    console.log(`${name}  "${text}"`);
  }
}

console.log("\nPlay them, then set SARVAM_TTS_SPEAKER=<name> in .env.local and in Vercel.");
