# Udan (உடன்) — hands-free Tamil voice gym coach

Built on Sarvam AI for the Sarvam Year-End Hackathon, **Hit the Gym** track.

You say your goal out loud in Tamil. Udan builds the session, calls every set and rest out loud in
Tamil, takes your reps by voice, answers "why is this exercise here?", swaps the movement when
something hurts, and saves the session so the next one is a little harder.

**The screen is in English. The voice is in Tamil.** Every line the coach says exists twice, in one
place: `en` for the screen, `ta` for the speaker. Nothing Tamil is ever printed, and nothing English is
ever sent to the voice model.

| Part | Sarvam product |
| --- | --- |
| Voice in | Saaras `saaras:v4`, `mode: translate` — she speaks Tamil, the screen gets English. The phone converts each clip to 16 kHz mono WAV before upload (REST caps at 30s) |
| Thinking | 105B — `sarvam-105b-conversations` while coaching, `sarvam-105b` for the plan |
| Voice out | Bulbul `bulbul:v3`, voice `ishita`, `ta-IN` |

---

## 1. Where the API key goes (read this first)

The key goes in **two places only**. Never in the code, never in GitHub.

**A. Local testing** — make a file called `.env.local` in the project folder, next to `package.json`:

```
SARVAM_API_KEY=sk_your_key_here
```

A template is in this zip: `.env.local.example`. Copy it, rename to `.env.local`, paste your key after the `=`.

**B. On Vercel** — Project → **Settings → Environment Variables → New**

- Name: `SARVAM_API_KEY`
- Value: your key
- Environments: Production, Preview, Development

Then **Deployments → ⋯ → Redeploy**. A running deployment does not see a new variable until it is rebuilt.

Two notes about your existing project:

- It already has a variable called `SARVAM_KEY`. The code reads `SARVAM_API_KEY` first and falls back to
  `SARVAM_KEY`, so the deploy keeps working whichever name you use. Both live in `lib/sarvam.ts`.
- `UDAN_CODE` from the old HTML version is no longer used. You can delete it.

`.env.local` is in `.gitignore`, so the key cannot be committed by accident.

The old `index.html` and Python file in the repo are not used by this version. Delete them when you copy
these files in, so the repo has one app in it.

---

## 2. Run it locally

Needs **Node 18.18 or newer** (`node -v`). Chrome is the best browser for the mic.

```bash
npm install
cp .env.local.example .env.local     # then open .env.local and paste your key
npm run dev
```

Open <http://localhost:3000>.

The header shows a green **Sarvam ready** pill when the server can see the key. If it says **Key needed**,
the file is missing, the name is wrong, or the dev server was already running before you created it
(stop it with `Ctrl+C` and run `npm run dev` again).

Without a key the app still opens, still builds a plan and still steps through the session by button or
typed text. Only the voice is off. That is deliberate, so the UI can be checked before the key is in.

---

## 3. Deploy to Vercel

```bash
git add -A
git commit -m "Udan: full Next.js build with the voice loop"
git push
```

Then check one setting, because this repo used to be plain HTML + Python:

> **Project → Settings → Build & Development Settings**
> **Framework Preset = Next.js.** Clear any **Output Directory** override.

Then redeploy. Your URL stays <https://udan-umber.vercel.app>.

---

## 4. The one file that talks to Sarvam

**`lib/sarvam.ts`**

Every Sarvam call is in that file:

- `transcribeAudio(blob)` — speech to text (Saaras)
- `synthesizeSpeech(text)` — text to speech (Bulbul)
- `chat()` / `chatJson()` — the 105B chat models
- `parseJsonLoose()` — pulls the JSON object out of a model reply

Model names sit in one object at the top, so swapping the voice or the model is a one-line change:

```ts
export const MODELS = {
  stt: "saaras:v4",
  sttMode: "translate",             // Tamil speech -> English text for the screen.
                                    // Use "transcribe" to keep her words in Tamil script.
  tts: "bulbul:v3",
  ttsSpeaker: "ishita",             // Tamil female voice. Try "ratan" for a male coach.
  chat: "sarvam-105b-conversations",
  chatPlan: "sarvam-105b",
  language: "ta-IN",
};
```

**Audio format.** Sarvam's speech-to-text takes wav, mp3 and raw pcm_s16le. Phones do not record any of
those: Chrome on Android records `webm/opus`, iOS Safari records `mp4/aac`. So the browser converts every
clip before uploading it — `lib/wav.ts` decodes the recording with the Web Audio API, downmixes it to
mono, resamples it to 16 kHz through an `OfflineAudioContext`, and writes a 16-bit PCM WAV by hand. No
server work, no ffmpeg, nothing to install. If a browser refuses to decode the clip, the original file is
sent instead, so it behaves no worse than before.

On the server side, a 400 from Sarvam is now a real error and is shown as-is (its own message, on the red
line). Only a 5xx is retried, once.

The other half of the language split is **`lib/lines.ts`**. A `Line` is `{ en, ta }`, and every canned
line the app says is written once there, in both languages. The exercise catalog in
`lib/exercises.ts` follows the same shape: `name_en` / `name_ta`, `cue_en` / `cue_ta`,
`why_en` / `why_ta`. The coaching model is asked for `reply_en` and `reply_ta` in the same JSON, and
the server refuses a turn where only one of them arrived.

Nothing else in the project calls `api.sarvam.ai`. The key stays on the server; the browser only ever
talks to the four routes below, and none of them return the key.

---

## 5. How it is put together

```
app/
  page.tsx                 the app shell
  globals.css              all styling (dark, mobile first, Noto Sans Tamil)
  api/stt/route.ts         mic clip  -> Tamil transcript
  api/tts/route.ts         Tamil text -> WAV audio
  api/plan/route.ts        goal (+ last session) -> today's plan
  api/coach/route.ts       one coaching turn: what she said -> reply + new state
  api/health/route.ts      is the key visible to the server?
components/
  UdanApp.tsx              the whole flow: setup -> plan -> session -> done
  SetupScreen.tsx          goal, by voice or typing
  PlanScreen.tsx           the plan, before you start
  SessionScreen.tsx        current exercise, mic, rest timer
  DoneScreen.tsx           summary, saved to history
  MicButton.tsx            the big mic, with its states
  VoiceInput.tsx           small mic for the goal field
lib/
  sarvam.ts                every Sarvam call  <-- the file to change
  lines.ts                 every line in both languages: { en, ta }
  wav.ts                   phone recording -> 16 kHz mono WAV
  coach.ts                 prompts, plan builder, the session state machine
  exercises.ts             the exercise catalog with proper Tamil names
  recorder.ts              mic recording with silence detection
  player.ts                audio playback, one <audio> element
  storage.ts               session history in localStorage
```

Three decisions worth knowing:

1. **The server owns the session.** The model returns an intent (`log_set`, `swap`, `pain`, `explain`,
   `finish`) and a Tamil line. The server moves the cursor, logs the reps and picks the replacement
   exercise. A model that misreads the room can be wrong about the words; it cannot corrupt the session.
2. **Exercises come from a fixed catalog** (`lib/exercises.ts`) with the English and Tamil name written
   out for each. The model picks ids, never invents an exercise, so the Tamil is always spelled right
   and the English on screen is always the same wording.
3. **Nothing hard-fails.** No key, no network, model returns junk: the plan falls back to a local plan,
   the coach falls back to keyword replies, the buttons work without any API call. The session always
   finishes.

---

## 6. Demo script (what to record)

1. Open the site on the phone. Tap the mic and say (in Tamil):
   *"இன்னிக்கு கால் டே, நாற்பது நிமிஷம், டம்பெல் மட்டும் இருக்கு."*
   → the plan appears in English, and it reads the first exercise out loud in Tamil.
2. Say *"ரெடி"* → the set starts, the mic comes back on by itself.
3. Finish a set and say *"பத்து ரெப்"* → the reps are logged, the rest timer starts, and it calls the next set.
4. Ask *"இது எதுக்கு?"* → it explains why that exercise is in today's plan.
5. Say *"முதுகு வலிக்குது"* → it stops that movement and swaps in a safe one.
6. Tap **முடி** → the summary, saved for next time.

The screen is the fallback, the voice is the product: after you say *"ரெடி"* you should not have to
touch the phone again until the session ends.

---

## 7. If something goes wrong

| What you see | What it means |
| --- | --- |
| Header says **Key needed** | `.env.local` missing or misnamed, or the dev server started before you made it. Restart it. |
| Red banner: *No Sarvam API key on the server* | Same thing, but the request reached the server. Check the variable name. |
| Sarvam 401 | The key is wrong or was rotated. Paste it again. |
| Sarvam 402 | The Sarvam account is out of credits. |
| Sarvam 429 | Too many requests in a minute. Wait a few seconds. |
| "Microphone blocked" | The browser blocked the mic. Chrome → the padlock → Site settings → Microphone → Allow. |
| "Didn't catch that" repeats | Speak a little louder and closer, right after the mic lights up. A clip with no speech in it is dropped on the phone, so it never costs an API call. |
| "Speech to text failed (400) — …" | The line after the dash is Sarvam's own message, so read it out. It is passed straight through, not summarised. |
| "Preparing audio…" sits there | It is converting the clip to WAV. A second or two is normal; a long pause means the browser could not decode the recording, and it falls back to uploading the original. |
| Her words show up in Tamil script instead of English | `sttMode` in `lib/sarvam.ts` is set to `transcribe`; it ships as `translate`. |
| No sound on iPhone Safari | Tap the mic once first (that unlocks audio), and check the silent switch. |
| Vercel build fails / "No framework detected" | Set **Framework Preset = Next.js** and clear the Output Directory. |
| Plan looks generic | That is the offline plan, which appears when the model call failed. Check the key and the credits. |

---

## 8. Limits

- General training guidance, **not medical advice**. The coach stops a movement when it hears pain words,
  but it cannot catch every phrasing. If something hurts, stop.
- One clip per sentence: Sarvam's REST speech endpoint takes up to 30 seconds, so the app records short
  clips and stops on silence.
- History lives in the browser (`localStorage`), so it is per device. The next session gets harder from
  that history.
- Needs internet, a mic, and the screen on (the mic needs the tab in the foreground).
