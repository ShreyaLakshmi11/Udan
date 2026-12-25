# Udan (உடன்)

**Trains with you.**

A hands-free Tamil voice coach for the gym. You speak your goal, Udan builds the session, then coaches you through it out loud, set by set, so you never touch your phone mid-workout.

Built for the **Sarvam AI Year-End Hackathon**, Resolution 02: Hit the Gym.

## The problem

Every fitness app is English-first and screen-first. Mid-set, with your hands on a bar, you cannot read a screen. And for a Tamil speaker there is almost nothing that talks back in their own language, so beginners copy random YouTube videos or pay for a trainer they cannot afford.

YouTube talks at you. Udan talks with you.

## What it does

1. You press the mic and say what you want: full body, 20 min, dumbbells only
2. Udan builds today's session and reads each set and rest out loud
3. You log reps by voice: done, 12 reps
4. Ask why this exercise and it answers in one Tamil line
5. Say shoulder hurts and it swaps the exercise
6. The session is saved, so next time it knows what you lifted

## How it works

mic audio -> Saaras v4 (speech to text)
          -> Sarvam 105B (builds the session)
          -> Bulbul (text to speech)
          -> audio reply

One loop: listen, think, speak.

Every Sarvam call sits behind speech.py and coach.py, so the speech stack can be swapped without touching the app.

## Sarvam products used

- Saaras v4 for speech to text
- Sarvam 105B for building the session
- Bulbul for text to speech

## Status

Work in progress, built 25 to 30 December 2026.

- [x] Text to speech in Tamil
- [ ] Speech to text
- [ ] Session builder
- [ ] Full voice loop
- [ ] Deployed web app
- [ ] Session history

## Running it

export SARVAM_KEY="your-api-key"
python3 tts.py "வணக்கம்"

## Roadmap

Login once more than one person uses it, a native app so the mic keeps working with the screen locked, and a trainer mode where a trainer sets the plan and the member hears it.
