/**
 * Udan speaks Tamil, and shows English.
 *
 * Every line the user reads exists in two forms:
 *   en - plain English  -> what the screen shows
 *   ta - Tamil script   -> what Bulbul speaks
 *
 * They are written together, here or in the catalog, so a line is authored once
 * and the screen and the voice can never drift apart.
 */

export interface Line {
  en: string;
  ta: string;
}

export const line = (en: string, ta: string): Line => ({ en, ta });

export function asLine(value: Partial<Line> | null | undefined, fallback: Line): Line {
  if (!value) return fallback;
  const en = (value.en || "").trim();
  const ta = (value.ta || "").trim();
  if (en && ta) return { en, ta };
  if (en) return { en, ta: fallback.ta };
  if (ta) return { en: fallback.en, ta };
  return fallback;
}

/** Muscle group, for the small line on the exercise card. */
export const GROUP_EN: Record<string, string> = {
  legs: "Legs",
  push: "Chest & shoulders",
  pull: "Back & arms",
  core: "Core",
  full: "Full body",
};

/**
 * Canned coach lines. Anything the model does not have to invent lives here,
 * in both languages, once.
 */
export const LINES = {
  intro: (title: Line, exercise: Line, sets: number, reps: string): Line =>
    line(
      `${title.en}. First up: ${exercise.en}. ${sets} sets of ${reps}. Say "ready" when you're set.`,
      `${title.ta}. முதல் எக்ஸர்சைஸ் ${exercise.ta}. ${sets} செட், ${reps} ரெப். ரெடியா? "ரெடி" னு சொல்லுங்க.`,
    ),

  nextSet: (exercise: Line, set: number, reps: string, sets: number): Line =>
    line(
      `Rest over. ${exercise.en}, set ${set} of ${sets}, ${reps} reps. Ready?`,
      `ரெஸ்ட் முடிஞ்சது. அடுத்து ${exercise.ta}, ${set} வது செட், ${reps} ரெப். ரெடியா?`,
    ),

  sessionDone: line("Session done. Good work!", "செஷன் முடிஞ்சது. நல்ல வேலை!"),

  skip: (exercise: Line | null, isLast: boolean): Line =>
    isLast
      ? line(
          "No problem, we'll skip the last one. That's the session done.",
          "சரி, கடைசி ஒன்னு விட்டுடுவோம். செஷன் முடிஞ்சது.",
        )
      : line(
          `No problem, we skip ${exercise?.en ?? "that one"}. On to the next exercise.`,
          `பரவாயில்ல, ${exercise?.ta ?? "இது"} விட்டுடுவோம். அடுத்த எக்ஸர்சைஸ் போகலாம்.`,
        ),

  finish: line(
    "Okay, that's today. Good work. Go rest.",
    "சரி, இன்னிக்கு இவ்ளோ தான். நல்ல வேலை, ரெஸ்ட் எடுங்க.",
  ),

  /* offline coach (used when the model call fails) */
  pain: line(
    "Stop that movement. Don't push through pain. We'll swap it for something safe.",
    "நிறுத்துங்க, அந்த மூவ்மென்ட் வேண்டாம். வலி இருக்கும்போது தள்ளக்கூடாது. வேற எக்ஸர்சைஸ் மாத்திடலாம்.",
  ),
  swap: line("Sure, swapping that exercise.", "சரி, வேற எக்ஸர்சைஸ் போடுறேன்."),
  repeat: (exercise: Line | null, reps: string): Line =>
    line(
      exercise ? `Right now: ${exercise.en}, ${reps} reps.` : "Saying it again.",
      exercise ? `இப்போ ${exercise.ta}, ${reps} ரெப். செய்யுங்க.` : "மீண்டும் சொல்றேன்.",
    ),
  logged: (reps: number): Line =>
    line(`${reps} reps. Nice. Rest up.`, `${reps} ரெப், சூப்பர். ரெஸ்ட் எடுங்க.`),
  chat: line(
    "Got it. Ready for the next set? Tell me the reps when you're done.",
    "சரி. அடுத்த செட் ரெடியா? ரெப் முடிஞ்சா எண்ணை சொல்லுங்க.",
  ),
  explainFallback: (why: Line | null): Line =>
    why ?? line("It works the whole body.", "இது முழு உடம்புக்கும் வேலை கொடுக்கும்."),
  sessionOver: line(
    "Session's done. Good work today.",
    "செஷன் முடிஞ்சது. நல்ல வேலை, இன்னிக்கு இவ்ளோ தான்.",
  ),
};
