/**
 * Turning what she said into a command.
 *
 * Numbers are the whole problem here. A model can chat, but "sixty five" has to
 * become 65 every single time, in the middle of a set, in five languages. So the
 * parsing is deterministic and lives here; the model is only asked when this
 * finds nothing.
 *
 * Everything is lowercased and stripped of punctuation first, then matched
 * against a small grammar of gym sentences.
 */

export type VoiceCommand =
  | { kind: "log"; reps: number | null; weightKg: number | null; exerciseHint: string | null }
  | { kind: "adjust"; delta: number }
  | { kind: "same" }
  | { kind: "nav"; action: "next" | "skip" | "back" | "restart" | "finish" | "repeat" | "start" }
  | { kind: "ask"; what: "sets" | "time" | "weight" | "now" }
  | { kind: "fix"; action: "undo" | "deleteLast"; weightKg: number | null; reps: number | null }
  | { kind: "none" };

/* ----------------------------------------------------------------- numbers --- */

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
  // Tamil, transliterated and in script
  onnu: 1, onru: 1, rendu: 2, randu: 2, moonu: 3, naalu: 4, anju: 5, aindhu: 5, aaru: 6,
  ezhu: 7, ettu: 8, onbadhu: 9, pathu: 10, patthu: 10, paththu: 10, padhinonnu: 11,
  pannendu: 12, padhinmoonu: 13, padhinaangu: 14, padhinaindhu: 15, padhinaaru: 16,
  padhinezhu: 17, padhinettu: 18, padhonbadhu: 19, irubadhu: 20, irupathu: 20,
  muppadhu: 30, naarpadhu: 40, ambadhu: 50, arupadhu: 60, arupathu: 60, ezhuadhu: 70,
  enbadhu: 80, thonnooru: 90, nooru: 100,
  ஒன்று: 1, ஒன்னு: 1, ரெண்டு: 2, இரண்டு: 2, மூணு: 3, மூன்று: 3, நாலு: 4, நான்கு: 4,
  அஞ்சு: 5, ஐந்து: 5, ஆறு: 6, ஏழு: 7, எட்டு: 8, ஒன்பது: 9, பத்து: 10, பதினொன்று: 11,
  பன்னிரண்டு: 12, பதின்மூன்று: 13, பதினான்கு: 14, பதினைந்து: 15, பதினாறு: 16,
  பதினேழு: 17, பதினெட்டு: 18, பத்தொன்பது: 19, இருபது: 20, முப்பது: 30, நாற்பது: 40,
  ஐம்பது: 50, அறுபது: 60, எழுபது: 70, எண்பது: 80, தொண்ணூறு: 90, நூறு: 100,
  // Hindi, transliterated
  ek: 1, do: 2, teen: 3, chaar: 4, char: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7,
  aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15,
  solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, tees: 30, chalees: 40,
  pachas: 50, saath: 60, sath: 60, sattar: 70, assi: 80, nabbe: 90, sau: 100,
  // Telugu, Kannada, Malayalam, transliterated
  oka: 1, okati: 1, rendu_t: 2, moodu: 3, naalugu: 4, aidu: 5, aaru_t: 6, edu: 7, enimidi: 8,
  tommidi: 9, padi: 10, padihenu: 11, pannendu_t: 12, padimoodu: 13, padinaalugu: 14,
  padihaidu: 15, iruvai: 20, muppai: 30, nalubhai: 40, yabhai: 50, aravai: 60,
  ondu: 1, eradu: 2, mooru: 3, naalku: 4, aidhu: 5, aaru_k: 6, elu: 7, entu: 8, ombattu: 9,
  hattu: 10, hadinaidu: 15, ippattu: 20, muvattu: 30, nalavattu: 40, aivattu: 50,
  aravattu: 60, embattu: 80, tombattu: 90, nooru_k: 100,
  onnu_m: 1, randu_m: 2, moonnu: 3, naalu_m: 4, anchu: 5, aaru_m: 6, ezhu_m: 7, ettu_m: 8,
  onpathu: 9, pathu_m: 10, irupathu_m: 20, muppathu: 30, nalpathu: 40, anpathu: 50,
  arpathu: 60, ezhupathu: 70, enpathu: 80, thonnooru_m: 90, noottu: 100,
};

const TENS = new Set([20, 30, 40, 50, 60, 70, 80, 90]);

/** All the numbers in a phrase, in the order they were said. */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  const tokens = text.split(/[\s,]+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i += 1) {
    const raw = tokens[i].replace(/[^a-z0-9\u0900-\u0d7f]/g, "");
    if (!raw) continue;
    if (/^\d{1,3}$/.test(raw)) {
      out.push(Number(raw));
      continue;
    }
    const word = ONES[raw];
    if (word === undefined) continue;
    // "sixty five" -> 65, "one hundred" -> 100
    const next = tokens[i + 1]?.replace(/[^a-z0-9\u0900-\u0d7f]/g, "");
    const nextVal = next ? ONES[next] : undefined;
    if (TENS.has(word) && nextVal !== undefined && nextVal > 0 && nextVal < 10) {
      out.push(word + nextVal);
      i += 1;
      continue;
    }
    if (word === 100 && out.length && out[out.length - 1] < 100) {
      out[out.length - 1] = out[out.length - 1] * 100;
      continue;
    }
    out.push(word);
  }
  return out;
}

/* ------------------------------------------------------------------ words --- */

const WEIGHT_WORDS = /(kg|kgs|kilo|kilos|kilogram|kilogram|weight|பாரம்|கிலோ|kilo|vajan|bhara|weightu)/;
const REP_WORDS = /(rep|reps|repetition|times|thadava|தடவை|bar|baari)/;

const NAV: { re: RegExp; action: "next" | "skip" | "back" | "restart" | "finish" | "repeat" | "start" }[] = [
  { re: /^(next|next exercise|agla|adutha|next one)\b/, action: "next" },
  { re: /^(skip|skip this|vittudu|chhod do)\b/, action: "skip" },
  { re: /^(back|previous|pichla|munnaadi)\b/, action: "back" },
  { re: /^(restart|start over|reset|marupadi|phir se)\b/, action: "restart" },
  { re: /^(done|finish|end|stop|mudinjathu|khatam)\b/, action: "finish" },
  { re: /^(repeat|again|say again|thirumba)\b/, action: "repeat" },
  { re: /^(start|go|ready|begin|chalo|podo)\b/, action: "start" },
];

const ASK: { re: RegExp; what: "sets" | "time" | "weight" | "now" }[] = [
  { re: /(how many sets|sets left|sets remaining|evlo set|kitne set)/, what: "sets" },
  { re: /(how long|time left|time remaining|evlo neram|kitna time)/, what: "time" },
  { re: /(what weight|how much weight|evlo weight|kitna weight)/, what: "weight" },
  { re: /(what now|what next|what should i do|enna panradhu|ab kya)/, what: "now" },
];

const FIX: { re: RegExp; action: "undo" | "deleteLast" }[] = [
  { re: /(undo|undo that|take that back|vendaam|wapas)/, action: "undo" },
  { re: /(delete last|remove last|last set delete|wrong entry|thappu)/, action: "deleteLast" },
];

const SAME = /(same again|same weight|same as last|adhe|wahi|repeat that weight)/;
const ADD = /(add|increase|plus|jaada|kooduthal)\s*/;
const MINUS = /(minus|reduce|decrease|less|kammi)\s*/;

/** The whole parse: one command, or none. */
export function parseVoice(raw: string): VoiceCommand {
  const text = (raw || "")
    .toLowerCase()
    .replace(/[.,!?;:"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return { kind: "none" };

  // corrections first: "no, sixty five" is a correction, not a new set
  for (const f of FIX) {
    if (f.re.test(text)) {
      const nums = numbersIn(text);
      return { kind: "fix", action: f.action, weightKg: nums[0] ?? null, reps: nums[1] ?? null };
    }
  }

  // "no, sixty five" / "not sixty, sixty five"
  if (/^(no|not|actually|sorry|wait)\b/.test(text)) {
    const nums = numbersIn(text);
    if (nums.length) return { kind: "fix", action: "undo", weightKg: nums[nums.length - 1], reps: null };
  }

  for (const a of ASK) if (a.re.test(text)) return { kind: "ask", what: a.what };

  for (const n of NAV) if (n.re.test(text)) return { kind: "nav", action: n.action };

  if (SAME.test(text)) return { kind: "same" };

  const deltaMatch = text.match(/(?:add|increase|plus|jaada|kooduthal|minus|reduce|decrease|less|kammi)\s+(?:by\s+)?(\w+)/);
  if (deltaMatch) {
    const n = numbersIn(deltaMatch[1])[0];
    if (n !== undefined) {
      const negative = /(minus|reduce|decrease|less|kammi)/.test(deltaMatch[0]);
      return { kind: "adjust", delta: negative ? -n : n };
    }
  }

  // a set: numbers plus, usually, a weight or a rep word
  const nums = numbersIn(text);
  const hasWeight = WEIGHT_WORDS.test(text);
  const hasReps = REP_WORDS.test(text);

  if (nums.length === 0) return { kind: "none" };

  // "60 for 8", "60 by 8", "60 x 8"
  const forMatch = text.match(/(\d{1,3})\s*(?:for|by|x|×)\s*(\d{1,2})/);
  if (forMatch) {
    return { kind: "log", weightKg: Number(forMatch[1]), reps: Number(forMatch[2]), exerciseHint: null };
  }

  if (nums.length >= 2) {
    // the bigger number is the weight, unless a word says otherwise
    const [a, b] = nums;
    if (hasReps && !hasWeight) return { kind: "log", weightKg: a > 30 ? a : null, reps: b, exerciseHint: null };
    if (hasWeight) return { kind: "log", weightKg: a, reps: b, exerciseHint: null };
    return { kind: "log", weightKg: Math.max(a, b), reps: Math.min(a, b), exerciseHint: null };
  }

  const single = nums[0];
  if (hasWeight) return { kind: "log", weightKg: single, reps: null, exerciseHint: null };
  if (hasReps || single <= 30) return { kind: "log", weightKg: null, reps: single, exerciseHint: null };
  return { kind: "log", weightKg: single, reps: null, exerciseHint: null };
}
