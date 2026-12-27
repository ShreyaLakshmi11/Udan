import { LANGS, type Lang } from "./lang";

/**
 * Which language a session runs in.
 *
 * She said it plainly: once the coach has started speaking a language, it
 * should keep speaking it. So the language is decided once per session and then
 * held, and the decision is:
 *
 *   - a language picked in Profile wins outright, from the first clip;
 *   - with Auto detect, the first thing she says in the session decides, and
 *     only when the recogniser is sure: a real sentence (two words or more) at
 *     0.6 confidence or better. A single "ready" misheard as English used to
 *     move the whole session, and that is what this guard stops;
 *   - once decided, nothing moves it until the session ends.
 *
 * A language the app does not speak (Marathi, say) is never adopted.
 */
export interface LockInput {
  /** The language already locked for this session, or null. */
  locked: Lang | null;
  /** True when the picker is on Auto detect. */
  auto: boolean;
  /** The language picked in Profile. */
  picked: Lang;
  /** What the recogniser said it heard, mapped to a language we speak. */
  detected: Lang | null;
  confidence: number | null;
  /** Words in the transcript. */
  words: number;
}

export interface LockResult {
  /** The language this turn is written and spoken in. */
  lang: Lang;
  /** What the session is locked to afterwards. Null means still open. */
  locked: Lang | null;
  /** True when this turn is the one that decided the language. */
  decided: boolean;
}

const MIN_CONFIDENCE = 0.6;
const MIN_WORDS = 2;

export function lockLanguage(input: LockInput): LockResult {
  if (input.locked) return { lang: input.locked, locked: input.locked, decided: false };

  if (!input.auto) {
    return { lang: input.picked, locked: input.picked, decided: true };
  }

  const sure =
    input.detected !== null &&
    LANGS.some((l) => l.id === input.detected) &&
    (input.confidence ?? 0) >= MIN_CONFIDENCE &&
    input.words >= MIN_WORDS;

  if (sure && input.detected) {
    return { lang: input.detected, locked: input.detected, decided: true };
  }

  // Not sure yet: answer in what she picked, and stay open for a clearer turn.
  return { lang: input.picked, locked: null, decided: false };
}
