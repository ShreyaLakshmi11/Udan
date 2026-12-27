# Udan (உடன்)

A hands-free, voice-first gym coach. You say what you are training, Udan builds the session, coaches every set out loud in your language, and saves what you finished.

Built for the **Sarvam AI Year-End Hackathon**, Hit the Gym track.

**Live:** https://udan-umber.vercel.app

---

## What it does

You open it, type a name, and then you never have to touch the screen again. The phone stays in your pocket or on the floor and the session runs on voice:

1. Say what you are training ("leg day, forty minutes", or just tap a muscle on the body map).
2. Udan builds a session from a catalogue of 30 movements, filtered to your level.
3. It greets you by name, calls the exercise, the sets and the dose, and arms a timer that starts when you say ready.
4. You say "ready", do the set, and say your reps when you finish. It logs them and starts the rest.
5. Mid-set you can say "stop", "how many sets left", "why this exercise", "swap it", "my knee hurts", or "next exercise". It answers out loud.
6. At the end the session is saved, points and a streak are added, and the next session is built from the last one.

The screen is in English. The voice is in the language you pick: Tamil, Hindi, Telugu, Kannada, Malayalam, or auto-detect. The session language is decided once, at the first thing you say, and then it is held for the whole session: the recogniser is pinned to it, so a word misheard as English cannot switch the session halfway.

---

## The voice loop

The hard part of a hands-free coach is not the model call, it is the turn taking. What is actually built:

- **One tap starts everything.** Browsers only allow audio and the microphone inside a user gesture, so the session screen has one tap that unlocks audio, opens the mic and greets you. After that the mic stays open, and the screen says so before you start: you talk, you don't tap.
- **Half duplex.** The listener is muted while the coach is speaking, so the coach never transcribes its own voice through the speaker.
- **Barge-in.** If you start talking while it is speaking, it stops mid-sentence and listens. The pending speech promise resolves rather than hanging, so the next turn is not stuck behind it.
- **Continuous listening with a speech gate.** Clips are cut on silence, converted to 16 kHz mono WAV on the phone, and sent to the speech model. A clip with no speech in it is dropped without a request.
- **Language decided once.** The greeting is always English. If a language is picked in Profile, that is the session language from the first clip. On auto-detect, the first thing you say decides it, and only when the recogniser is sure: two words or more at 0.6 confidence. A single word or an unsupported language decides nothing. Once decided, nothing moves it until the session ends.
- **Self-recovery.** If the microphone is suspended (screen lock, tab switch, a phone call), it retries twice on its own before asking for a tap, and it keeps a wake lock while a session runs.
- **Stop.** An outlined Stop pill on the session screen ends it: it closes the mic, cuts the coach mid-sentence, clears the timers, releases the wake lock and lands back on Workouts. A stopped session is discarded, but the sets already logged still count toward the day.

---

## How Sarvam is used

Every Sarvam call in the project lives in `lib/sarvam.ts`. Nothing else imports `api.sarvam.ai`, and the key is read from the server environment only, never sent to the browser.

| Part | Model | Used for |
| --- | --- | --- |
| Speech in | `saaras:v4`, mode `translate`, pinned to the session language | Turning a spoken clip into the line the screen shows and the coach acts on |
| Voice out | `bulbul:v3`, named speaker per language (e.g. `ishita` for `ta-IN`) | Every line the coach says, in your language, at a pace tuned for a gym floor |
| Thinking, mid-set | `sarvam-105b-conversations` | The live coaching turn: understand the reply, decide the intent, write the line in your language |
| Thinking, planning | `sarvam-105b` | Building the session from your goal, your level and your last session |
| Thinking, diet | the chat model through the same client | One day of eating built to your protein and calorie targets, with a local fallback |

Model names are overridable by environment variable (`SARVAM_STT_MODEL`, `SARVAM_TTS_MODEL`, `SARVAM_CHAT_MODEL`, `SARVAM_PLAN_MODEL`, `SARVAM_TTS_SPEAKER`), so swapping a model is a config change, not a code change.

Two things keep the app honest when the model is slow or unreachable:

- **Deterministic voice commands first.** "Stop", "next", "repeat", "sixty five for eight", "my knee hurts" and the rest are parsed locally, without a model call. The model is only asked when the grammar finds nothing.
- **Local fallbacks.** A plan, a diet day and a coaching line all have a hand-written fallback, so a Sarvam outage costs quality, not the session.

---

## What is in the app

Five tabs.

- **Workouts.** The home screen. A body map where one muscle lights up and writes the goal, a goal box you can type or speak into, and a "Today" strip that says what is left of today's plan. After 6pm, if today's plan is not done, one dismissible line names what is left. A rest day says so and stays quiet.
- **Plan.** The week, Monday to Sunday, with rest days. Each day lists its movements with sets and dose, holds read in seconds ("Plank 2 × 30s"), and a Start button for today.
- **Diet.** One day of eating, given as ranges, built from your body weight rather than your training level: protein and calories come from the weight, and the level only moves the carbs around the session. With no weight saved it falls back to a range for your level and says so, with one tap to add the weight. It says plainly on the screen that it is general guidance, not medical or dietetic advice.
- **Progress.** Sessions, sets and reps all time, a volume line, personal bests per movement, a body measurement log with weight and body fat, and a weekly leaderboard at the top. Only days you actually logged appear.
- **Profile.** Name, weight, training level, appearance, coach voice, history, log out, and the owner view.

Other things that are built and not decoration:

- **Level per movement.** Beginner, intermediate and advanced change the movements, the sets, the rest and the dose, not just the label. A beginner is not handed barbell work.
- **Holds are held.** Plank, side plank, wall sit, hollow hold, farmer's carry and dead hang carry a time unit through the plan, the session screen and the spoken line, and scale in seconds.
- **Today tracking.** The day is marked done only by a session run to the end. Stopping partway discards the session; the sets you already logged still count toward the strip.
- **History.** Finished sessions with their sets, points and a streak. Stored in the browser, and in Postgres when a database is configured.
- **This week's board.** Progress opens with everyone training on this app this week, ranked by points, top 20, username and session count only, your own row highlighted. It reads from the shared database; with no database it says so instead of showing an empty table. It is not a global ranking and it covers only people using this deployment.
- **Share on X.** One button on the history screen opens a pre-filled post with your real streak, sessions, points and the app link. Nothing posts from the server, and nothing is sent unless you tap it.
- **Owner view.** You are both the owner and a user. Profile, then Owner view, then a passcode shows every user, when they were last seen, their session count and their recent sessions. The same data is at `/admin`. Both are gated by `ADMIN_PASSCODE` on the server; nothing is returned without it.

---

## Stack

- **Next.js 15** App Router, **React 19**, **TypeScript**, plain CSS with tokens and a real dark mode. No UI framework, no animation beyond a button press and a loading bar.
- **Sarvam AI** for speech to text, text to speech and the chat model, behind `lib/sarvam.ts`.
- **Postgres** (`pg`) for sessions and the weekly board, optional: with no `DATABASE_URL` the app uses the browser's localStorage, the board says it needs the shared database, and nothing looks broken.
- **Vercel** for hosting. The app is installable to a phone home screen and opens full screen.

---

## Run it locally

```bash
git clone https://github.com/ShreyaLakshmi11/udan
cd udan
npm install
```

Create `.env.local` next to `package.json` (it is gitignored):

```
SARVAM_API_KEY=your_key_here
```

Get a key from https://dashboard.sarvam.ai. Then:

```bash
npm run dev
```

Open http://localhost:3000. Without a key the app still builds a plan and runs the screens, and the voice is what is missing.

Optional variables, by name only:

| Variable | What it does |
| --- | --- |
| `SARVAM_API_KEY` | Sarvam key. Required for voice. `SARVAM_KEY` is also accepted. |
| `DATABASE_URL` | Postgres connection string. Without it, history stays in the browser and the weekly board stays empty. The tables are created on first use. |
| `ADMIN_PASSCODE` | Turns on `/admin` and the in-app owner view. Without it both answer "owner view is off". |
| `UDAN_DAILY_CALL_CAP` | Caps Sarvam calls per day for the whole deploy (default 400), with a per-IP rate limit on top. |

The database is created by the app, not by hand: three tables (`users`, `sessions`, `sets`) are made on the first request that needs them.

---

## Data and privacy

- There are no accounts and no passwords. A username is a local key on the phone; a random device token, hashed on the server, is what finds that name's sessions. No route takes a username from the URL, so one person cannot read another's history by naming them.
- The weekly board returns a username, points, session count and rank, and nothing else: no history rows, no measurements, no device ids.
- The Sarvam key never reaches the browser. Every call is made from a route handler.
- Audio is converted and sent for transcription; nothing is stored server side beyond the session rows: day, focus, sets, reps, points, level, and one row per set.
- The owner passcode is kept in that tab's sessionStorage only, and logging out clears it.

---

## What is deliberately not built

- **Camera or form checking.** An earlier build used the camera to watch a lift. It was removed on purpose: it was unreliable, and it fought the hands-free idea. Reps are what you say they are.
- **Accounts.** No email, no password, no password reset. The username is the account.
- **Offline use.** The app needs the network to talk to Sarvam. History falls back to the browser, but the session itself is not offline.
- **Push notifications.** The 6pm nudge is a line inside the app, not a notification, and it asks for no permission.
- **A native app.** It is a web app installed to the home screen, not an App Store or Play Store build.
- **Nutrition beyond the diet tab.** No calorie counting, no macro tracking, no food database.
- **Trainer or multi-user coaching.** The owner view lists users; it does not coach them.
- **A social network.** There is a weekly board for this deployment and a share to X. There are no friends, no follows, no comments and no global ranking.

Also true, and worth saying: the diet tab gives general guidance rather than medical or dietetic advice, the plan is a model's output shaped by a fixed catalogue, and the app has been tested on one phone and in desktop Chrome, not across devices.

---

## Repo layout

```
app/            routes and pages
  api/          sarvam proxies (stt, tts), plan, coach, diet, session, history, leaderboard, admin, health
  admin/        the owner page
components/     screens: workouts, plan, diet, progress, profile, session, done, history, owner, leaderboard
lib/
  sarvam.ts     the only file that talks to Sarvam
  coach.ts      the coaching turn, voice commands, plan building
  exercises.ts  the movement catalogue: names in five languages, level, unit, how-to
  week.ts       the seven-day plan and the session built from a day
  lines.ts      every spoken line, once per language
  today.ts      the day's done and left, per username per date
  diet.ts       the diet day and its local fallback
  db.ts         Postgres, optional
  storage.ts    localStorage: history, measurements, preferences
public/         icons and the logo
scripts/        audition-tts.mjs, for listening to voices while tuning
```

---

## Credits

Speech to text, text to speech and the chat model are **Sarvam AI** (`saaras:v4`, `bulbul:v3`, `sarvam-105b`). Everything else in this repository was built for the hackathon.
