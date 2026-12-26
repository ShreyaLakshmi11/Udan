/**
 * Languages Udan can speak. The screen stays English; this only changes the
 * voice: what Saaras listens for, what Bulbul says, and what the coach model
 * writes in.
 *
 * Adding a language means adding an entry here plus its column in lib/lines.ts
 * and lib/exercises.ts. No session logic changes.
 */

export type Lang = "ta" | "hi" | "te" | "kn" | "ml" | "en";

/**
 * "auto" means: send the clip with language_code=unknown and let Saaras tell us
 * what she spoke. The picker is then an override, not a requirement.
 */
export type LangMode = Lang | "auto";

export interface LangOption {
  id: Lang;
  label: string;
  native: string;
  /** BCP-47 code for Saaras and Bulbul */
  code: string;
  /** Bulbul voice, from Sarvam's recommended speaker table for that language */
  speaker: string;
  /** how the language names itself inside a sentence, for prompts */
  promptName: string;
  script: string;
}

export const LANGS: LangOption[] = [
  {
    id: "ta",
    label: "Tamil",
    native: "தமிழ்",
    code: "ta-IN",
    speaker: "ishita",
    promptName: "Tamil",
    script: "Tamil script",
  },
  {
    id: "hi",
    label: "Hindi",
    native: "हिन्दी",
    code: "hi-IN",
    speaker: "priya",
    promptName: "Hindi",
    script: "Devanagari",
  },
  {
    id: "te",
    label: "Telugu",
    native: "తెలుగు",
    code: "te-IN",
    speaker: "neha",
    promptName: "Telugu",
    script: "Telugu script",
  },
  {
    id: "kn",
    label: "Kannada",
    native: "ಕನ್ನಡ",
    code: "kn-IN",
    speaker: "ishita",
    promptName: "Kannada",
    script: "Kannada script",
  },
  {
    id: "ml",
    label: "Malayalam",
    native: "മലയാളം",
    code: "ml-IN",
    speaker: "pooja",
    promptName: "Malayalam",
    script: "Malayalam script",
  },
  {
    id: "en",
    label: "English",
    native: "English",
    code: "en-IN",
    // Bulbul v3 speakers are language-agnostic: the same voice reads en-IN.
    speaker: "ishita",
    promptName: "English",
    script: "Latin script",
  },
];

/**
 * The languages that have their own written lines. English speaks the English
 * text it already shows on screen, so it needs no column of its own.
 */
export type SpokenLang = Exclude<Lang, "en">;

export const DEFAULT_LANG: Lang = "ta";

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && LANGS.some((l) => l.id === value);
}

export function langOption(lang: Lang): LangOption {
  return LANGS.find((l) => l.id === lang) ?? LANGS[0];
}

/** BCP-47 code -> a voice we have. Anything else (English, Bengali, ...) is null. */
export function langFromCode(code: string | null | undefined): Lang | null {
  if (!code) return null;
  const short = code.split("-")[0].toLowerCase();
  const found = LANGS.find((l) => l.id === short || l.code.toLowerCase() === code.toLowerCase());
  return found ? found.id : null;
}
