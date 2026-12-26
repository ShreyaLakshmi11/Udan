# Udan (உடன்) — hands-free Tamil voice gym coach

Built on Sarvam AI for the Sarvam Year-End Hackathon, **Hit the Gym** track.

You say your goal out loud. Udan builds the session, calls every set and rest out loud in your
language, runs a timer for each set, takes your reps by voice, answers "why is this exercise here?",
swaps the movement when something hurts, and saves the session so the next one is a little harder.

- **Language choice.** Tamil, Hindi, Telugu, Kannada or Malayalam for the voice, picked on the setup
  screen. The screen itself stays English.
- **A timer per set.** It counts the set, pauses when you say stop, and the next exercise is one word away.
- **How to do it.** Every exercise card shows the setup, the movement and the one mistake to avoid.
- **Equipment pictures.** Drawn as inline SVG, one per equipment type, so they load instantly and work offline.
- **Optional camera form check.** Off by default. Turn it on during a session and the phone watches your form
  with MediaPipe Pose, counts reps, and the coach says the correction out loud. No server, no key, no cost.

**The screen is in English. The voice is in the language she picked.** Every line the coach says exists
twice, in one place: `en` for the screen, and the spoken version for the speaker. Nothing non-English is
ever printed, and nothing English is ever sent to the voice model.

| Part | Sarvam product |
| --- | --- |
| Voice in | Saaras `saaras:v4`, `mode: translate` — she speaks her language, the screen gets English. The phone converts each clip to 16 kHz mono WAV before upload (REST caps at 30s) |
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
  api/session/route.ts     save one finished workout (Postgres, optional)
  api/history/route.ts     the last 20 workouts for this device
  api/history/[id]/route.ts  one workout with every set
  api/health/route.ts      is the key visible to the server? is a database there?
components/
  UdanApp.tsx              the whole flow: setup -> plan -> session -> done
  SetupScreen.tsx          goal, by voice or typing
  LangPicker.tsx           the voice language chips
  EquipmentIcon.tsx        the five equipment drawings (inline SVG)
  CameraMode.tsx           the optional camera panel: video, skeleton, rep count
  PlanScreen.tsx           the plan, before you start
  SessionScreen.tsx        current exercise, mic, rest timer
  DoneScreen.tsx           summary, saved to history
  HistoryScreen.tsx        past sessions from the server (or the browser)
  MicButton.tsx            the big mic, with its states
  VoiceInput.tsx           small mic for the goal field
lib/
  sarvam.ts                every Sarvam call  <-- the file to change
  pose.ts                  MediaPipe loader (camera mode only)
  formChecks.ts            the camera's geometry: angles, rep counting, issue debounce
  lang.ts                  the languages Udan can speak, voices and codes
  lines.ts                 every canned line, English + every spoken language
  wav.ts                   phone recording -> 16 kHz mono WAV
  coach.ts                 prompts, plan builder, the session state machine
  exercises.ts             the exercise catalog with proper Tamil names
  recorder.ts              mic recording with silence detection
  player.ts                audio playback, one <audio> element
  storage.ts               session history in localStorage (the offline copy)
  db.ts                    Postgres connection, schema, device token -> user id
  device.ts                the device token and display name in localStorage
  historyApi.ts            the browser side of /api/session and /api/history
```

Three decisions worth knowing:

1. **The server owns the session.** The model returns an intent (`log_set`, `swap`, `pain`, `explain`,
   `finish`) and a Tamil line. The server moves the cursor, logs the reps and picks the replacement
   exercise. A model that misreads the room can be wrong about the words; it cannot corrupt the session.
2. **Exercises come from a fixed catalog** (`lib/exercises.ts`) with the English and Tamil name written
   out for each. The model picks ids, never invents an exercise, so the Tamil is always spelled right
   and the English on screen is always the same wording.
3. **One data edit adds a language.** `lib/lang.ts` lists the languages, `lib/lines.ts` holds the
   spoken lines and the per-movement coaching cues, and `lib/exercises.ts` holds each exercise's name in
   every language. The session logic, the timer and the routes never change.

4. **Nothing hard-fails.** No key, no network, model returns junk: the plan falls back to a local plan,
   the coach falls back to keyword replies, the buttons work without any API call. The session always
   finishes.

---

## 6. Voice commands

| You say | What happens |
| --- | --- |
| "ready" / "go" | The set timer runs |
| "stop" / "wait" | The set timer pauses |
| "ten reps" / "பத்து ரெப்" | The set is logged, the rest timer starts |
| "finish" / "next exercise" | Moves to the next exercise |
| "why" / "how do I do this" | Explains the position and the mistake to avoid |
| "my back hurts" | Stops that movement and swaps in a safe one |
| "end workout" | Ends the session (the Finish button does the same) |

Every one of these also works from the buttons and the text box, because a mic can fail in a gym.

## 7. Demo script (what to record)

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

## 8. The camera form check (optional)

Off by default, switched on with the **Camera** toggle during a session.

- Pose estimation runs in the browser: MediaPipe Pose Landmarker, loaded on demand from a CDN only when you
  turn the camera on, so the voice-only session stays light. It tries the GPU first and falls back to the CPU
  delegate, which is what most Android browsers end up using.
- The skeleton is drawn on a canvas over the video. Reps are counted from the joint that defines the
  movement: knee angle for a squat, wrist height for a press or a pull, torso angle for a hinge.
- Checks are specific and few: knee tracking and depth on a squat, elbow flare and wrist stacking on a press,
  hip sag on a plank, back rounding on a hinge, elbow drift on a curl. A fault has to stay visible for
  about 0.7 seconds before it is spoken, and the same fault is not repeated for nine seconds.
- It only feeds the same log path the voice uses, once per set, so the camera and the microphone can never
  both log the same set.
- If the camera is refused or the model will not load, it says so once and the voice session carries on.

Nothing here touches the server, the key, or the Sarvam bill.

## 9. If something goes wrong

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

## 10. Limits

- The set timer is a pace guide, not a rep counter. It estimates from the target reps (4 seconds each,
  or the seconds written in the plan) and it never decides anything about your session.
- General training guidance, **not medical advice**. The coach stops a movement when it hears pain words,
  but it cannot catch every phrasing. If something hurts, stop.
- One clip per sentence: Sarvam's REST speech endpoint takes up to 30 seconds, so the app records short
  clips and stops on silence.
- History lives in the browser (`localStorage`), so it is per device. The next session gets harder from
  that history.
- Needs internet, a mic, and the screen on (the mic needs the tab in the foreground).

### Cost guard (so a public link cannot drain your Sarvam balance)

Every call to `/api/stt`, `/api/tts`, `/api/plan` and `/api/coach` passes one cheap in-memory check
in `lib/limits.ts` before it reaches Sarvam:

| Limit | Value | What the app says when it trips |
| --- | --- | --- |
| Per device | 60 calls a minute | "Too many requests from this device. Try again in a minute." |
| All devices | 400 calls a day | "Udan has used up today's voice budget. Try again tomorrow." |

Both come back as HTTP 429 with `{"error", "detail", "status"}`, the same shape the routes already
use, so the message appears in the red bar at the top of the screen. Blocked calls are not counted,
so a blocked client cannot extend its own window. `GET /api/health` reports the state:
`limits: { dailyCap, usedToday, perIpPerMinute }`.

To raise or lower the daily cap, set `UDAN_DAILY_CALL_CAP` in `.env.local` and in Vercel (min 20,
default 400). One voice turn costs 3 calls (speech to text + coach + text to speech) and one spoken
cue costs 1, so a full workout is roughly 60 to 100 calls: the default 400 is about four to six full
sessions a day. The counter is per server process, so a cold start or a second serverless instance
starts its own count; treat 400 as a soft ceiling, not a hard bill.

---

## 11. History in Postgres (optional, and worth it)

Session history is the one thing a judge can click after the demo. It is stored in Postgres when a
database is configured, and in the browser when it is not. Nothing else in the app changes either way.

### What it stores

| Table | Columns |
| --- | --- |
| `users` | `id`, `display_name`, `created_at` |
| `sessions` | `id`, `user_id`, `started_at`, `finished_at`, `focus`, `language`, `total_sets`, `total_reps`, `duration_seconds` |
| `sets` | `id`, `session_id`, `exercise_key`, `set_index`, `reps`, `completed_at`, `form_flags` |

The tables create themselves on the first history call (`create table if not exists` in `lib/db.ts`), so
there is no SQL to run and no migration step.

### How you become a user, with no login

On the first visit the browser mints a random device token and keeps it in `localStorage`. Every history
call sends it in an `x-udan-device` header. The server stores only a SHA-256 hash of it, and that hash is
the `users.id`. No password, no email, nothing to forget. The optional display name lives next to it and
is shown on the history screen; you set it once with the "Add" button there.

Consequence worth knowing: a different browser, or clearing site data, is a different user with its own
history. That is the trade for having no login.

### Turn it on in Vercel (what she clicks)

1. Open the project on vercel.com, then the **Storage** tab.
2. **Create Database** -> choose **Postgres** (Neon, Supabase or Vercel's own all work; the free tier is
   plenty).
3. On the database page, **Connect** it to the `udan` project, and pick **all environments**.
4. Vercel adds the connection string to the project's environment variables by itself, as
   `DATABASE_URL` or `POSTGRES_URL` (the code reads either, plus the pooled variants).
5. **Deployments** -> the newest one -> **Redeploy**. Environment variables only take effect on a new
   build.

No connection string is typed by hand anywhere.

### How to tell it worked

- `https://udan-umber.vercel.app/api/health` shows `"db":{"configured":true,"source":"DATABASE_URL"}`.
- Finish a session, open **See your history**: the footer says "Stored in Postgres on the server."
- Vercel -> **Logs**: `POST /api/session 200` right after the session ends.
- In the database's SQL console: `select count(*) from sessions;` goes up by one per workout.

### Running locally with a database

Paste a connection string into `.env.local` as `DATABASE_URL` and restart `npm run dev`. Leave it out and
history stays in the browser, which is the default.

### The routes

| Route | What it does |
| --- | --- |
| `POST /api/session` | Saves one finished workout and its sets. Idempotent: sending the same session id twice does not duplicate it. |
| `GET /api/history` | The last 20 workouts for this device, newest first, with a per-exercise summary. |
| `GET /api/history/[id]` | One workout with every set, only for the device that owns it. |

All three return the same `{ error, detail, status }` shape as the Sarvam routes when something goes
wrong, and none of them touch the Sarvam counter: database calls are not voice calls, so the daily cap in
`lib/limits.ts` only ever counts `/api/stt`, `/api/tts`, `/api/plan` and `/api/coach`.

---

## 12. Language: auto-detect first, picker as override

The "Auto" chip is selected by default. With it on, the clip goes to Sarvam with
`language_code=unknown`, which is Sarvam's own auto-detect mode; the response carries the language it heard
(`language_code`) and how sure it is (`language_probability`). Udan then switches the coach voice and the
spoken lines to that language for the rest of the session and remembers it for the next one.

- If the confidence is below 0.5, or the language is not one of the five voices in `lib/lang.ts`, Udan stays
  in Tamil and says nothing about it on screen. No error, no fuss.
- Tapping a language chip turns auto off for good until she taps Auto again.
- The transcript is still English on screen: the STT call runs in `translate` mode, so whatever she speaks
  comes back in English regardless of the detected language.

## 13. Points, streaks and levels

Everything is derived from the history that already exists, so points cannot drift from the sessions and
nothing is awarded that she did not do. There is no separate score table.

| Rule | Points |
| --- | --- |
| Finish a session | 25 |
| Every set logged | 2 |
| Streak bonus, once the streak is 2+ days | 5 per day in the current streak |

Levels: First rep (0), Warm-up (120), Regular (300), Committed (550), Strong (900), Relentless (1400),
Udan (2000). The next level is always shown as a real number of points away.

Where it shows: a points/streak/level strip on the first screen (tap it to open history), a points card at
the top of the history screen, and the reward moment when a session ends (points counted up, streak, next
level, then the summary; tap the card to skip the count).

With Postgres configured the numbers come from the server history (last 20 sessions). Without it they come
from the browser copy (last 10 sessions), so the fallback still shows points.

---

## What is in this build (round 6)

**Profile, no login.** First open asks for a name and nothing else. It is stored in this browser
(`udan.name.v1`), shows in the header, greets her out loud on the next open ("Hello Shreya"), and
signs the reward screen. No password, no email, no account.

**One mode per session.** After the plan, a picker asks: **Voice only** or **Camera**. The session runs
in that mode; they never run together. Camera mode states what it needs (propped-up phone, whole body
in frame, decent light) and shows live checks for all three. If the camera cannot see her, it stops
counting and says which check failed, and the voice keeps working.

**Training level.** Beginner / Intermediate / Advanced on the setup screen, remembered per profile
(`udan.difficulty.v1`). It changes the plan for real: sets, reps, rest and the kind of lift are scaled
in `lib/difficulty.ts`, the coach's wording changes with it, and a harder session earns more points
(beginner ×1, intermediate ×1.15, advanced ×1.3) on the same level thresholds.

**Day and night.** A toggle in the header. Light mode has its own palette (cream ground, near-black
ink, darker coral and amber that pass contrast on light), not an inverted dark theme. The system
preference decides on the first visit, then her choice wins (`udan.theme.v1`).

**Language, end to end.** With Auto selected the clip is sent with `language_code=unknown`; Sarvam's
top detected language is adopted regardless of confidence (short clips used to be quietly answered in
Tamil); the coach is asked for that language; and the reply is checked to actually be in it before it
is spoken. If the model returns the wrong language, the written line for that language is used
instead, so the text and the voice can never disagree. The session shows what was heard and what
language it answered in.

**The microphone is visible.** A live level meter shows what the mic is hearing, and a clip now ends
on silence the way it should: the fix for "I said ready and it did not hear me" was that an automatic
capture never finished, so every clip was thrown away as "no speech" after 18 seconds.
