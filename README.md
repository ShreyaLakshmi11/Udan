# Udan (உடன்)

A hands-free voice coach for the gym. You say what you are training, Udan builds the session, and it
calls every set out loud in your language while you lift. The phone stays down.

**Live:** https://udan-umber.vercel.app
**Repo:** https://github.com/ShreyaLakshmi11/udan

Built for the Sarvam AI Year-End Hackathon, gym track.

## The problem

Most people in a gym are training without a coach. A first-timer copying whatever machine is free,
someone between trainers, anyone who cannot pay for a session a week. What they lose is the thing a
trainer actually gives them: someone who decides what today is, counts the sets, says when to rest,
and notices when a day gets skipped.

A trainer on a gym floor has the opposite problem. They can plan for twenty members, but they cannot
stand next to each one for forty minutes, so most of a member's session happens with nobody watching.

Udan is the coach in the member's pocket for the first case, and the trainer's assistant for the
second: the session runs on its own, in the member's own language, and the trainer can still see who
trained and who did not.

## How it works

1. Say what you are training ("leg day, forty minutes") or tap a muscle on the body map.
2. Udan builds the session from a catalogue of 30 movements, filtered to your level.
3. It greets you by name and calls the first exercise, the sets and the dose.
4. You say "ready", do the set, and say your reps when you finish. It logs them and starts the rest.
5. Mid-set you can say "stop", "how many sets left", "why this exercise", "swap it", "my knee hurts",
   or "next exercise". It answers out loud.
6. At the end the session is saved, points and a streak are added, and your history and progress
   update.

The screen is in English. The voice is whatever you picked. Every line the coach can say exists twice
in one table, an English version for the screen and a spoken version for the speaker, so nothing
English is sent to the voice model and nothing non-English is printed.

## Features

### Getting in

- **A username, not an account.** No password, no email, nothing to recover. The name is the local
  key for that person's sessions, weight, measurements, level, food choices and reminder.
- **Level picked at the start.** Beginner, Intermediate or Advanced on the way in, with a one-line
  explanation of each. The first plan is built for it, and Profile has the same three chips for when
  you finish Beginner and want the next one.
- **Optional weight.** Used only to work out protein and calorie ranges, and it can be changed later
  in Profile.
- **Two people, one phone.** Each name keeps its own everything. Switching names starts clean and
  switching back brings that name's own numbers with it. Nothing is copied from the person before.

### The session

- **Hands-free after one tap.** One tap unlocks audio, opens the microphone and greets you. After
  that the mic stays open for the whole session.
- **Half duplex.** The listener is muted while the coach is speaking, so it never transcribes its own
  voice through the speaker.
- **Barge-in.** Start talking while it is speaking and it stops mid-sentence and listens.
- **A live mic meter.** A level bar against the exact gate the listener is using, so a dead mic and a
  quiet room do not look the same.
- **Voice commands, parsed on the phone.** Ready, stop, pause, resume, next, repeat, undo, skip, swap,
  finish, "how many sets left", "how much time", "what weight", "why this exercise", "my knee hurts".
  These are matched locally without a model call, and the model is only asked when the grammar finds
  nothing.
- **Set and rest timers.** A set timer armed by "ready" and a rest countdown that calls you back.
- **Holds are held.** Plank, side plank and the other holds carry a time unit through the plan, the
  screen and the spoken line, and scale in seconds.
- **It survives a phone call.** If the microphone is suspended by a screen lock, a tab switch or a
  call, it retries on its own before asking for a tap, and it holds a wake lock so the phone cannot
  sleep mid-set.
- **A stop button.** Stopping partway discards the session, and the sets you already logged still
  count on the Today strip.

### The plan

- **The week, Monday to Sunday,** with two rest days. Each day lists its movements with sets and dose,
  and holds read in seconds ("Plank 2 x 30s").
- **Start today** turns the day into a live session.
- **Missed days rebalance.** If a training day goes by with no session, the next training day covers
  it with one extra movement from the day you missed, at your level, and the Plan screen says so:
  "You missed Push on Fri 25 Dec, so today covers it." Rest days stay rest days and say where the
  work went instead. Nothing is dumped on one day, so a run of missed days is paid back one day at a
  time instead of stacking two hard sessions back to back.
- **Levels change the work, not the label.** Beginner, Intermediate and Advanced change the
  movements, the sets, the reps and the rest. A beginner is not handed barbell work.

### Diet

- **Vegetarian or non-vegetarian**, chosen at the top of the Diet tab, and the day is built around it.
  A vegetarian day has no meat, fish or eggs anywhere, and a model-written day that breaks that rule
  is thrown away and rebuilt locally.
- **Extras** on top: no eggs, no whey.
- **It follows the training.** A pull day, a leg day and a rest day do not eat the same way.
- **Ranges from your own weight** when you have entered one: 1.6 to 2.0 g of protein per kg on a
  training day and 1.4 to 1.7 on a rest day, with calories from body weight as well. With no weight
  saved it falls back to a range for your level and says so.
- **Says what it is.** General guidance, not medical or dietetic advice, stated on the screen.
- **Never empty.** If the model is slow or down, a locally built day fills the tab.

### Progress and rewards

- **Sessions, sets and reps** all time, a volume line, and personal bests per movement.
- **A body log** for weight and body fat, per name, with only the days you actually logged.
- **Points and levels.** 25 for finishing a session, 2 for every set, a streak bonus for consecutive
  days, and fixed thresholds so the next level is always a real number. Harder levels are worth more.
- **A weekly leaderboard** on the Progress tab, ranked by the points earned this week. Usernames and
  numbers only, and it needs the shared database to be on; without it the tab says so and keeps your
  own history.
- **Share to X.** One button on the done screen and on history, with your real streak and points in
  the text and the live app as the link. Nothing is posted from a server.
- **History.** Every finished session with its sets, in the browser and in Postgres when a database
  is configured.

### The reminder

- **A card at 6pm** on a day you have not started, over whichever tab you are on: "time to train",
  what is left, then Start training, Later (30 minutes) or Not today.
- **An optional phone notification** when you allow it, which reaches you if the app is open in the
  background. Permission is only asked when you tap the switch.
- **Off in one tap** from Profile, per name.

### For a gym or a trainer

- **An owner view**, in Profile behind a passcode and at /admin: every member on that deployment, when
  they were last seen, how many sessions they finished and their most recent ones. Nothing is shown
  without the passcode.

### On a phone

- **Installable.** Add to home screen and it opens full screen, portrait, with its own icon.
- **Light, dark or the system's choice**, and the whole app follows, including the drawn diagrams.
- **The back button stays inside the app.** It goes to the page you came from instead of closing it,
  and only leaves when there is nowhere left inside to go.
- **Built to be read at arm's length** on a gym floor: one accent colour, big targets, geometry
  instead of images, so nothing blurs on a mid-range phone.
- **One column on a laptop.** The app stays phone-width and centred on a wide screen, with the tab bar
  inside the same column rather than stretched across the window.

## Sarvam models

Every Sarvam call in the project lives in `lib/sarvam.ts`. Nothing else talks to `api.sarvam.ai`, and
the key is read on the server only, never sent to the browser.

| Part | Model | What it does |
| --- | --- | --- |
| Speech in | `saaras:v4`, translate mode, `language_code=unknown` for auto-detect | Turns the clip you just spoke into the line the screen shows and the coach acts on |
| Voice out | `bulbul:v3`, a named speaker per language | Every line the coach says, at a pace tuned for a gym floor |
| Coaching turn | `sarvam-105b-conversations` | Reads what you said, picks the intent, writes the reply in your language |
| Session plan | `sarvam-105b` | Builds the session from your goal, your level and your last session |
| Diet day | the same chat client | One day of eating that follows the training day |

Model names are overridable by environment variable, so swapping a model is a config change.

Two things keep the app honest when the model is slow or unreachable: the deterministic voice
commands above, and a hand-written local fallback for the plan, the diet day and the coaching line. A
Sarvam outage costs quality, not the session.

## Languages

Voice in **Tamil, Hindi, Telugu, Kannada, Malayalam and English**, plus **auto-detect**, which sends
the clip without a language code and lets Saaras say what you spoke. Pick one in Profile, or leave it
on auto-detect and let the first sentence decide; the session then stays locked to that language until
it ends, so one misheard word cannot flip a Tamil session into English.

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

A key is free from https://dashboard.sarvam.ai. Then:

```bash
npm run dev
```

Open http://localhost:3000. Without a key the app still builds a plan, shows the diet and runs every
screen; only the voice is missing, and the app says so on the first tab.

Optional variables, by name only:

| Variable | What it does |
| --- | --- |
| `SARVAM_API_KEY` | The Sarvam key. Required for voice. `SARVAM_KEY` is also accepted. |
| `DATABASE_URL` | Postgres connection string. Without it, history and the leaderboard stay in the browser. The tables create themselves on first use. |
| `ADMIN_PASSCODE` | Turns on /admin and the in-app owner view. Without it both are off. |
| `UDAN_DAILY_CALL_CAP` | Caps Sarvam calls per day for the whole deploy (default 400), with a per-IP rate limit on top. |

## Try it in a minute

Open https://udan-umber.vercel.app, type any name, pick a level, and tap Start training. Tap the
microphone once, say "ready", then say the reps when you finish the set. Say "stop" to end the
session. The Diet tab needs no microphone; pick vegetarian or non-vegetarian and the day rebuilds.
There is a public sample of the coach's voice at https://udan-umber.vercel.app/api/sample?lang=ta.

## Stack

- **Next.js 15** App Router, **React 19**, **TypeScript**, and one stylesheet with tokens and a real
  dark mode. No UI framework.
- **Sarvam AI** for speech to text, text to speech and the chat models, all behind `lib/sarvam.ts`.
- **Postgres** (`pg`), optional, for sessions and the leaderboard.
- **Vercel** for hosting.
- The body map, equipment pictures, movement glyphs and the logo are all inline SVG drawn from the
  theme's own colours, so they are sharp at any size and follow dark mode.

## Where your data lives

The username is a local key on the phone, not an account. Sessions, weight, measurements, level, food
choices and the reminder are kept in this browser under that name, so two people sharing a phone do
not see each other's numbers, and nothing is uploaded for the app to work.

The only thing that leaves the phone during a session is the audio you speak, sent to Sarvam for
transcription. When the deployment has a database, finished sessions and the username behind them are
also stored there, which is what the leaderboard and the owner view read; the browser carries a random
token, hashed on the server, and no route accepts a username from the URL. Without a database, nothing
is stored anywhere but the phone.
