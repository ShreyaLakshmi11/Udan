import { nameEn, nameIn, alternativesFor, catalogForPrompt, getExercise, unitFor } from "./exercises";
import { difficultyOption, scalePlan, type Difficulty } from "./difficulty";
import { isLang, type Lang, type SpokenLang } from "./lang";
import { dose, line, patternCue, unitWord } from "./lines";
import { chatJson, hasSarvamKey, MODELS, SarvamError, type ChatMessage } from "./sarvam";
import { parseVoice, type VoiceCommand } from "./voiceParse";
import type {
  CoachResponse,
  CoachTurn,
  HistoryEntry,
  Intent,
  PlanItem,
  SessionPlan,
  SessionState,
} from "./types";

/* ============================================================================
 * 1. BUILDING THE SESSION PLAN
 * ========================================================================== */

function planSystem(lang: Lang, difficulty: Difficulty): string {
  return `You are Udan, a gym coach working in India. You build ONE training session for a real person who will do it right now, in a gym or at home.

RULES
- Choose exercises ONLY from the catalog. Copy the id exactly.
- 3 to 5 blocks, in this order: warm-up, main lift, second main lift, accessory, core.
- sets: 2 to 4. reps: a short string like "8-10", "12", or "30 sec" for holds.
- restSec: 45 to 90.
- load_en: a 2-4 word English hint about the weight, or "" when it is bodyweight.
- If LAST SESSION is given, make today slightly harder than it: one more set, or 2 more reps, or a heavier hint. Say that in focus_en.
- Respect the equipment and the time limit the user mentions in the goal.
- LEVEL (${difficulty}): ${difficultyOption(difficulty).guidance}

TWO LANGUAGES
- title_en and focus_en: plain English, for the screen.
- title_spoken and focus_spoken: the SAME words in the session language, because a voice model reads them aloud in that language. Short sentences. Keep gym words as gym words (squat, set, rep, rest, bench press).
- Title is 2-4 words. Focus is one sentence under 90 characters.

CATALOG (id | group | equipment | joints)
${catalogForPrompt(difficulty)}

Return ONLY this JSON object, nothing else:
{"title_en":"","title_spoken":"","focus_en":"","focus_spoken":"","blocks":[{"exerciseId":"","sets":3,"reps":"10","restSec":60,"load_en":""}]}`;
}

interface RawPlan {
  title_en?: string;
  title_spoken?: string;
  focus_en?: string;
  focus_spoken?: string;
  blocks?: {
    exerciseId?: string;
    sets?: number;
    reps?: string;
    restSec?: number;
    load_en?: string;
    load?: string;
  }[];
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** The dose as it is spoken, in her language: "12 reps", "30 seconds". */
function doseVars(reps: string | number, unit: "reps" | "sec" | undefined, lang: Lang) {
  return { reps: dose(reps, unit, lang), unit: unitWord(lang, unit) };
}

function normalizePlan(raw: RawPlan, lang: Lang): SessionPlan | null {
  const blocks: PlanItem[] = [];
  for (const b of raw.blocks || []) {
    const id = String(b.exerciseId || "").trim();
    const ex = getExercise(id);
    if (!ex) continue;
    if (blocks.some((x) => x.exerciseId === id)) continue;
    const unit = unitFor(id);
    const reps =
      unit === "sec"
        ? String(Math.min(90, Math.max(10, Number(/(\d+)/.exec(String(b.reps ?? "30"))?.[1] ?? 30))))
        : String(b.reps || "10").slice(0, 12);
    blocks.push({
      exerciseId: id,
      sets: clamp(Number(b.sets ?? 3), 2, 5),
      reps,
      unit,
      restSec: clamp(Number(b.restSec ?? 60), 20, 180),
      load_en: String(b.load_en || b.load || "").slice(0, 40),
    });
    if (blocks.length >= 6) break;
  }
  if (blocks.length < 3) return null;

  return {
    id: `plan_${Date.now()}`,
    title_en: String(raw.title_en || "Today's session").slice(0, 60),
    title_spoken: String(raw.title_spoken || spokenTitle(lang)).slice(0, 90),
    focus_en: String(raw.focus_en || "Start easy, focus on form.").slice(0, 140),
    focus_spoken: String(raw.focus_spoken || "").slice(0, 160),
    blocks,
    createdAt: new Date().toISOString(),
    source: "ai",
  };
}

/* --- offline plan ---------------------------------------------------------- */

function detectGroup(goal: string): "legs" | "push" | "pull" | "core" | "full" {
  const g = goal.toLowerCase();
  const has = (words: string[]) => words.some((w) => g.includes(w));
  if (has(["கால்", "kaal", "leg", "தொடை", "thodai", "squat", "கெண்டை", "kendai"])) return "legs";
  if (has(["மார்பு", "maarbu", "chest", "பெஞ்ச்", "bench", "தோள்", "thol", "shoulder", "push", "கை", "kai"]))
    return "push";
  if (has(["முதுகு", "mudhugu", "back", "pull", "இழு", "லாட்", "lat", "பைசெப்", "bicep"])) return "pull";
  if (has(["வயிறு", "vayiru", "core", "abs"])) return "core";
  return "full";
}

const FALLBACK_SETS: Record<string, string[]> = {
  legs: ["bodyweight_squat", "goblet_squat", "romanian_deadlift", "calf_raise", "plank"],
  push: ["dumbbell_press", "shoulder_press", "pushup", "tricep_pushdown", "plank"],
  pull: ["lat_pulldown", "barbell_row", "bicep_curl", "face_pull", "leg_raise"],
  core: ["plank", "dead_bug", "leg_raise", "russian_twist", "glute_bridge"],
  full: ["bodyweight_squat", "dumbbell_press", "seated_cable_row", "walking_lunge", "plank"],
};

const GROUP_TITLES: Record<string, { en: string; focus_en: string }> = {
  legs: { en: "Leg day", focus_en: "Quads, glutes, calves. Keep the form clean." },
  push: { en: "Chest & shoulders", focus_en: "Chest, shoulders, triceps." },
  pull: { en: "Back & arms", focus_en: "Back width, biceps, shoulder health." },
  core: { en: "Core day", focus_en: "Abs and mid-body stability." },
  full: { en: "Full body", focus_en: "Whole body in one session. Start easy." },
};

const SPOKEN_TITLE: Record<SpokenLang, string> = {
  ta: "இன்னிக்கு செஷன்",
  hi: "Aaj ka session",
  te: "Ee roju session",
  kn: "Ivattu session",
  ml: "Innu session",
};

/** English needs no translation: it speaks the English title. */
function spokenTitle(lang: Lang): string {
  if (lang === "en") return "Today's session";
  return SPOKEN_TITLE[lang as SpokenLang] ?? SPOKEN_TITLE.ta;
}

export function fallbackPlan(goal: string, lang: Lang): SessionPlan {
  const group = detectGroup(goal);
  const ids = FALLBACK_SETS[group];
  const meta = GROUP_TITLES[group];
  return {
    id: `plan_${Date.now()}`,
    title_en: meta.en,
    title_spoken: spokenTitle(lang),
    focus_en: meta.focus_en,
    focus_spoken: "",
    blocks: ids.map((id, i) => {
      const ex = getExercise(id)!;
      const isCore = ex.group === "core";
      return {
        exerciseId: id,
        sets: i === 0 ? 2 : 3,
        reps: unitFor(id) === "sec" ? "30" : "10",
        unit: unitFor(id),
        restSec: isCore ? 45 : 60,
        load_en: ex.equipment === "none" ? "" : "Moderate weight",
      };
    }),
    createdAt: new Date().toISOString(),
    source: "fallback",
  };
}

export async function buildPlan(
  goal: string,
  history: HistoryEntry[],
  lang: Lang,
  difficulty: Difficulty = "beginner",
): Promise<SessionPlan> {
  const cleanGoal = goal.trim().slice(0, 500) || "Full body workout, 30 minutes";
  if (!hasSarvamKey()) return fitLevel(fallbackPlan(cleanGoal, lang), difficulty);

  const last = history[history.length - 1];
  const lastSession = last
    ? `${last.date} - ${last.title_en}: ${last.exercises
        .map((e) => `${e.name_en} best ${e.reps} reps`)
        .join("; ")}. Total ${last.totalSets} sets, ${last.totalReps} reps.`
    : "none (first session)";

  const messages: ChatMessage[] = [
    { role: "system", content: planSystem(lang, difficulty) },
    {
      role: "user",
      content: `SESSION LANGUAGE: ${lang}\nLEVEL: ${difficulty}\nUSER GOAL: ${cleanGoal}\nLAST SESSION: ${lastSession}\nTODAY: ${new Date().toDateString()}`,
    },
  ];

  try {
    const raw = await chatJson<RawPlan>(messages, {
      model: MODELS.chatPlan,
      temperature: 0.5,
      maxTokens: 1200,
      reasoningEffort: null,
      timeoutMs: 45_000,
    });
    const plan = normalizePlan(raw, lang);
    return fitLevel(plan ?? fallbackPlan(cleanGoal, lang), difficulty);
  } catch (err) {
    console.error("buildPlan failed:", err instanceof Error ? err.message : err);
    return fitLevel(fallbackPlan(cleanGoal, lang), difficulty);
  }
}

/** Every plan, from the model or from the catalog, ends up shaped for the level. */
function fitLevel(plan: SessionPlan, difficulty: Difficulty): SessionPlan {
  return { ...plan, blocks: scalePlan(plan.blocks, difficulty) };
}


/* ============================================================================
 * 2b. VOICE COMMANDS - deterministic, no model
 *
 * "sixty five for eight" has to become 65 kg x 8 every time, in the middle of a
 * set. The model is only asked when the grammar below finds nothing.
 * ========================================================================== */

function lastLog(state: SessionState) {
  return state.log.length ? state.log[state.log.length - 1] : null;
}

/** What she lifted last time for this exercise, from this session first. */
function lastWeightFor(state: SessionState, blockIndex: number): number | null {
  for (let i = state.log.length - 1; i >= 0; i -= 1) {
    const l = state.log[i];
    if (l.block === blockIndex && typeof l.weightKg === "number") return l.weightKg;
  }
  return null;
}

function setsLeftHere(state: SessionState): number {
  const block = state.plan.blocks[state.block];
  if (!block) return 0;
  return Math.max(0, block.sets - state.set + 1);
}

export interface ScriptContext {
  timerLeft: number;
  restLeft: number;
}

/** Turn a parsed command into a coach turn, or null if it is not a command. */
function scriptedTurn(
  cmd: VoiceCommand,
  state: SessionState,
  lang: Lang,
  said: string,
  ctx: ScriptContext,
): { turn: CoachTurn; ask: CoachResponse["ask"] } | null {
  const block = state.plan.blocks[state.block];
  if (!block) return null;
  const ex = getExercise(block.exerciseId);
  const exName = ex ? nameIn(ex, lang) : "";
  const exEn = ex ? nameEn(ex) : "";
  const last = lastLog(state);
  const targetReps = Number(block.reps.match(/\d+/)?.[0] ?? 10);

  const make = (intent: Intent, l: { en: string; ta: string }, extra: Partial<CoachTurn> = {}) => ({
    turn: {
      intent,
      reps: null,
      swap_to: null,
      note_en: null,
      reply_en: l.en,
      reply_spoken: l.ta,
      source: "fallback" as const,
      ...extra,
    },
    ask: null as CoachResponse["ask"],
  });

  switch (cmd.kind) {
    case "log": {
      const reps = cmd.reps ?? parseRepsFromText(said) ?? targetReps;
      const weight = cmd.weightKg;
      const l =
        weight !== null
          ? line(lang, "loggedWeight", { weight, ...doseVars(reps, block.unit, lang) })
          : line(lang, "loggedReps", doseVars(reps, block.unit, lang));
      return make("log_set", l, { reps, weightKg: weight });
    }
    case "same": {
      const weight = last?.weightKg ?? lastWeightFor(state, state.block) ?? null;
      const reps = last?.reps ?? targetReps;
      const l =
        weight !== null
          ? line(lang, "sameAgain", { weight, ...doseVars(reps, block.unit, lang) })
          : line(lang, "loggedReps", doseVars(reps, block.unit, lang));
      return make("log_set", l, { reps, weightKg: weight });
    }
    case "adjust": {
      const base = last?.weightKg ?? lastWeightFor(state, state.block) ?? 0;
      const weight = Math.max(0, Math.round(base + cmd.delta));
      const reps = last?.reps ?? targetReps;
      return make(
        "log_set",
        line(lang, "adjusted", { weight, ...doseVars(reps, block.unit, lang) }),
        { reps, weightKg: weight },
      );
    }
    case "nav": {
      if (cmd.action === "next") return make("next_exercise", line(lang, "nextExercise", { ex: exName }, { ex: exEn }));
      if (cmd.action === "skip") return make("skip", line(lang, "skip", { ex: exName }, { ex: exEn }));
      if (cmd.action === "finish") return make("finish", line(lang, "finish"));
      if (cmd.action === "repeat") return make("repeat", line(lang, "repeat", { ex: exName, ...doseVars(block.reps, block.unit, lang) }, { ex: exEn, ...doseVars(block.reps, block.unit, "en") }));
      if (cmd.action === "start") return make("resume", line(lang, "resumed"));
      if (cmd.action === "back") return make("back", line(lang, "backOne", { ex: exName, set: state.set }, { ex: exEn, set: state.set }));
      return make("restart", line(lang, "restarted", { ex: exName }, { ex: exEn }));
    }
    case "ask": {
      if (cmd.what === "sets") return make("ask", line(lang, "setsLeft", { sets: setsLeftHere(state) }));
      if (cmd.what === "time") {
        const secs = ctx.restLeft > 0 ? ctx.restLeft : ctx.timerLeft;
        const text = secs > 0 ? `${Math.floor(secs / 60) ? `${Math.floor(secs / 60)} min ` : ""}${secs % 60}s` : "0s";
        return make("ask", line(lang, "timeLeft", { time: text }));
      }
      if (cmd.what === "weight") {
        const w = lastWeightFor(state, state.block);
        return w !== null
          ? make("ask", line(lang, "askWeight", { weight: w }))
          : make("ask", line(lang, "repeat", { ex: exName, ...doseVars(block.reps, block.unit, lang) }, { ex: exEn, ...doseVars(block.reps, block.unit, "en") }));
      }
      return make("ask", line(lang, "repeat", { ex: exName, ...doseVars(block.reps, block.unit, lang) }, { ex: exEn, ...doseVars(block.reps, block.unit, "en") }));
    }
    case "fix": {
      if (cmd.weightKg !== null && last) {
        // "no, sixty five": correct the weight on the set just logged
        const l = line(lang, "adjusted", { weight: cmd.weightKg, reps: last.reps });
        return make("undo", l, { weightKg: cmd.weightKg });
      }
      return make("undo", line(lang, "undone", { set: Math.max(1, state.set), sets: block.sets }));
    }
    default:
      return null;
  }
}

/* ============================================================================
 * 2. THE LIVE COACHING TURN
 * ========================================================================== */

function coachSystem(lang: Lang, difficulty: Difficulty): string {
  return `You are Udan, a gym coach. The user is mid-workout, hands on a bar, listening to you through a speaker. You cannot see her.

HER LEVEL: ${difficulty}. ${difficultyOption(difficulty).coach}

LANGUAGE
- reply_spoken must be in ${lang}, written in that language's own script, because a ${lang} voice model reads it aloud. Under 140 characters.
- reply_en is THE SAME SENTENCE in plain English, for the screen. Under 120 characters.
- One or two short sentences. No lists, no brackets, no emoji. It is read aloud.
- note_en is one short extra English line for the screen, or null.

PICK EXACTLY ONE INTENT
- "log_set": she finished the set and told you how many reps. Put the number in reps.
- "pause": she said stop, and the set timer should pause.
- "resume": she said go / ready, and the timer should run again.
- "next_exercise": she said she is done with this exercise and wants the next one.
- "skip": she wants to skip this set only.
- "swap": she wants a different exercise, or the machine is busy. swap_to = an id from SWAP CANDIDATES.
- "pain": something hurts. swap_to = a candidate that avoids that body part, or null. Tell her to stop that movement now.
- "explain": she asked why an exercise is there or how to do it. Answer it, change nothing.
- "finish": she wants to end the whole session.
- "repeat": she did not hear you.
- "chat": anything else.

SAFETY
- Never diagnose, never give medical advice.
- Sharp pain, chest pain or back pain: tell her to stop the session, not just the exercise.
- Never push through pain. Ever.

Return ONLY this JSON object, nothing else:
{"reply_en":"","reply_spoken":"","intent":"","reps":null,"swap_to":null,"note_en":null}`;
}

interface RawTurn {
  reply_en?: string;
  reply_spoken?: string;
  intent?: string;
  reps?: number | string | null;
  swap_to?: string | null;
  note_en?: string | null;
}

const INTENTS: Intent[] = [
  "undo",
  "back",
  "restart",
  "ask",
  "log_set",
  "skip",
  "explain",
  "swap",
  "pain",
  "finish",
  "chat",
  "repeat",
  "pause",
  "resume",
  "next_exercise",
];

/** The script each spoken language must actually appear in. */
const SCRIPT_FOR: Record<SpokenLang, RegExp> = {
  ta: /[\u0b80-\u0bff]/,
  hi: /[\u0900-\u097f]/,
  te: /[\u0c00-\u0c7f]/,
  kn: /[\u0c80-\u0cff]/,
  ml: /[\u0d00-\u0d7f]/,
};

const ANY_INDIC = /[\u0900-\u0d7f]/;

/**
 * Is this reply actually written in the language we are about to speak it in?
 *
 * The model is told to write reply_spoken in the session language, and it
 * usually does. When it does not - a Tamil sentence for an English session, an
 * English sentence for a Tamil one - the voice would read one language's words
 * with another language's mouth. That is the bug where she speaks English and
 * hears Tamil, so the text is checked, not assumed.
 */
export function spokenMatchesLang(text: string, lang: Lang): boolean {
  const clean = (text || "").trim();
  if (!clean) return false;
  if (lang === "en") return /[a-z]/i.test(clean) && !ANY_INDIC.test(clean);
  const re = SCRIPT_FOR[lang as SpokenLang];
  return re ? re.test(clean) : true;
}

function fallbackLineFor(
  intent: Intent,
  lang: Lang,
  exName: string,
  reps: string,
  unit?: "reps" | "sec",
) {
  switch (intent) {
    case "pain":
      return line(lang, "pain");
    case "swap":
      return line(lang, "swap");
    case "finish":
      return line(lang, "finish");
    case "skip":
      return line(lang, "skip", { ex: exName });
    case "pause":
      return line(lang, "paused");
    case "resume":
      return line(lang, "resumed");
    case "next_exercise":
      return line(lang, "nextExercise", { ex: exName });
    case "explain":
    case "repeat":
      return line(lang, "repeat", { ex: exName, ...doseVars(reps, unit, lang) }, { ex: exName, ...doseVars(reps, unit, "en") });
    default:
      return line(lang, "chat");
  }
}

function normalizeTurn(
  raw: RawTurn,
  lang: Lang,
  exName: string,
  reps: string,
  unit?: "reps" | "sec",
): CoachTurn {
  const intent = (INTENTS.includes(raw.intent as Intent) ? raw.intent : "chat") as Intent;
  const repsNum = raw.reps === null || raw.reps === undefined ? null : Number(raw.reps);

  const spoken = (raw.reply_spoken || "").trim();
  const english = (raw.reply_en || "").trim();
  // The spoken text has to be in the language the voice will use, or the line
  // comes from the written table instead of from the model.
  const usable = Boolean(spoken) && Boolean(english) && spokenMatchesLang(spoken, lang);
  const safe = usable ? { en: english, ta: spoken } : fallbackLineFor(intent, lang, exName, reps, unit);

  return {
    reply_en: safe.en.slice(0, 300),
    reply_spoken: safe.ta.slice(0, 300),
    intent,
    reps: repsNum !== null && Number.isFinite(repsNum) ? clamp(repsNum, 0, 200) : null,
    swap_to: raw.swap_to ? String(raw.swap_to) : null,
    note_en: raw.note_en ? String(raw.note_en).slice(0, 160) : null,
    source: "ai",
  };
}

export interface CoachInput {
  state: SessionState;
  said: string;
  history: { said: string; reply: string }[];
  lang: Lang;
  /** What the screen's clocks say, so "how long left" can be answered exactly. */
  timerLeft?: number;
  restLeft?: number;
}

function currentBlock(state: SessionState) {
  return state.plan.blocks[state.block];
}

function sessionLine(state: SessionState): string {
  const done = state.log.reduce((n, l) => n + l.reps, 0);
  const remaining = state.plan.blocks.length - state.block - 1;
  return `Session: ${state.plan.title_en}. Sets logged: ${state.log.length}. Reps logged: ${done}. Blocks left after this one: ${remaining}.`;
}

function swapCandidates(state: SessionState, avoidJoints: string[] = []) {
  const cur = currentBlock(state);
  const ex = cur ? getExercise(cur.exerciseId) : undefined;
  if (!ex) return [];
  const used = state.plan.blocks.map((b) => b.exerciseId);
  return alternativesFor(ex, used, avoidJoints).slice(0, 10);
}

function currentInfo(state: SessionState, lang: Lang) {
  const nb = currentBlock(state);
  const nex = nb ? getExercise(nb.exerciseId) : undefined;
  if (!nex || !nb) return null;
  return {
    name_en: nameEn(nex),
    name_spoken: nameIn(nex, lang),
    set: state.set,
    sets: nb.sets,
    reps: nb.reps,
    cue_spoken: patternCue(lang, nex.pattern),
    why_en: nex.why_en,
    why_spoken: patternCue(lang, nex.pattern),
  };
}

export async function coachTurn(input: CoachInput): Promise<CoachResponse> {
  const { state, said, lang } = input;
  const block = currentBlock(state);

  if (state.phase === "done" || !block) {
    const done = line(lang, "sessionDone");
    const turn: CoachTurn = {
      reply_en: done.en,
      reply_spoken: done.ta,
      intent: "finish",
      reps: null,
      swap_to: null,
      note_en: null,
      source: "fallback",
    };
    return { turn, lang_used: lang, state, restSec: 0, next: null, timer: null, current: null };
  }

  const ex = getExercise(block.exerciseId)!;
  const exName = nameIn(ex, lang);
  const candidates = swapCandidates(state);

  let turn: CoachTurn;
  let ask: CoachResponse["ask"] = null;

  const cmd = parseVoice(said);
  const scripted = scriptedTurn(cmd, state, lang, said, {
    timerLeft: input.timerLeft ?? 0,
    restLeft: input.restLeft ?? 0,
  });

  if (scripted) {
    turn = scripted.turn;
    ask = scripted.ask;
  } else if (!hasSarvamKey()) {
    turn = fallbackTurn(state, said, lang);
  } else {
    const stateBlock = `CURRENT
Exercise: ${ex.id} (${exName})
Set ${state.set} of ${block.sets}, target ${dose(block.reps, block.unit, "en")}, rest ${block.restSec}s
Why it is here: ${ex.why_en}
How to do it: ${ex.steps.setup} ${ex.steps.move} Avoid: ${ex.steps.avoid}
${sessionLine(state)}

SWAP CANDIDATES (id | joints)
${candidates.map((c) => `${c.id} | ${c.joints.join(",")}`).join("\n")}`;

    const level = state.difficulty ?? "beginner";
    const messages: ChatMessage[] = [
      { role: "system", content: `${coachSystem(lang, level)}\n\n${stateBlock}` },
    ];
    for (const h of input.history.slice(-6)) {
      if (h.said) messages.push({ role: "user", content: h.said });
      if (h.reply) messages.push({ role: "assistant", content: h.reply });
    }
    messages.push({ role: "user", content: said });

    try {
      const raw = await chatJson<RawTurn>(messages, {
        temperature: 0.7,
        maxTokens: 400,
        reasoningEffort: null,
        timeoutMs: 30_000,
      });
      turn = normalizeTurn(raw, lang, exName, block.reps, block.unit);
    } catch (err) {
      console.error("coachTurn failed:", err instanceof Error ? err.message : err);
      turn = fallbackTurn(state, said, lang);
    }
  }

  if (turn.intent === "log_set" && turn.reps === null) {
    const parsed = parseRepsFromText(said);
    if (parsed !== null) turn.reps = parsed;
  }

  if (turn.intent === "swap" || turn.intent === "pain") {
    const valid = candidates.some((c) => c.id === turn.swap_to);
    if (!valid) {
      const avoid = turn.intent === "pain" ? jointsFromText(said) : [];
      const pick = swapCandidates(state, avoid)[0] || candidates[0];
      turn.swap_to = pick ? pick.id : null;
    }
  }

  const { state: nextState, restSec, next } = applyTurn(state, turn, said, lang);
  const timer: CoachResponse["timer"] =
    turn.intent === "pause" ? "pause" : turn.intent === "resume" ? "resume" : null;

  return {
    turn,
    ask,
    lang_used: lang,
    state: nextState,
    restSec,
    next,
    timer,
    current: currentInfo(nextState, lang),
  };
}

/* ============================================================================
 * 3. STATE MACHINE - the server decides the session, never the model
 * ========================================================================== */

export function quickAction(state: SessionState, action: "skip" | "finish", lang: Lang): CoachResponse {
  const block = currentBlock(state);
  const ex = block ? getExercise(block.exerciseId) : undefined;
  const lastBlock = state.block >= state.plan.blocks.length - 1;
  const exName = ex ? nameIn(ex, lang) : "";
  const exEn = ex ? nameEn(ex) : "";

  const said =
    action === "finish"
      ? line(lang, "finish")
      : lastBlock
        ? line(lang, "skipLast")
        : line(lang, "skip", { ex: exName }, { ex: exEn });

  const turn: CoachTurn = {
    reply_en: said.en,
    reply_spoken: said.ta,
    intent: action,
    reps: null,
    swap_to: null,
    note_en: null,
    source: "fallback",
  };

  const { state: nextState, restSec, next } = applyTurn(state, turn, "", lang);
  return {
    turn,
    lang_used: lang,
    state: nextState,
    restSec,
    next,
    timer: null,
    current: currentInfo(nextState, lang),
  };
}

export function applyTurn(
  state: SessionState,
  turn: CoachTurn,
  said = "",
  lang: Lang = "ta",
): { state: SessionState; restSec: number; next: ReturnType<typeof line> | null } {
  const s: SessionState = JSON.parse(JSON.stringify(state));
  const blocks = s.plan.blocks;
  const block = blocks[s.block];
  let restSec = 0;

  const advance = () => {
    if (!block) return;
    if (s.set < block.sets) {
      s.set += 1;
      s.phase = "rest";
      restSec = block.restSec;
      return;
    }
    if (s.block < blocks.length - 1) {
      s.block += 1;
      s.set = 1;
      s.phase = "rest";
      restSec = blocks[s.block].restSec;
      return;
    }
    s.phase = "done";
  };

  /** Jump straight to the next exercise, whatever set we are on. */
  const jumpToNextExercise = () => {
    if (s.block < blocks.length - 1) {
      s.block += 1;
      s.set = 1;
      s.phase = "rest";
      restSec = blocks[s.block].restSec;
      return;
    }
    s.phase = "done";
  };

  switch (turn.intent) {
    case "log_set": {
      const reps = turn.reps ?? parseRepsFromText(said) ?? 0;
      const weightKg = turn.weightKg ?? null;
      s.log.push({ block: s.block, set: s.set, reps, weightKg, at: new Date().toISOString() });
      advance();
      break;
    }
    case "skip":
      advance();
      break;
    case "next_exercise":
      jumpToNextExercise();
      break;
    case "swap":
    case "pain": {
      const target = turn.swap_to ? getExercise(turn.swap_to) : undefined;
      if (target && block) {
        block.exerciseId = target.id;
        block.sets = Math.max(2, Math.min(block.sets, 3));
        if (!s.swaps.includes(target.id)) s.swaps.push(target.id);
        s.set = 1;
        s.phase = "rest";
        restSec = turn.intent === "pain" ? 40 : 30;
      }
      break;
    }
    case "undo": {
      // A weight correction carries the new number and only rewrites the entry.
      if (typeof turn.weightKg === "number" && s.log.length) {
        s.log[s.log.length - 1].weightKg = turn.weightKg;
        break;
      }
      // Take the last set back: the log entry goes, and the set she was on is
      // the set she is on again.
      if (s.log.length) {
        s.log.pop();
        if (s.set > 1) s.set -= 1;
        else if (s.block > 0) {
          s.block -= 1;
          s.set = blocks[s.block]?.sets ?? 1;
        }
        s.phase = "ready";
      }
      break;
    }
    case "back": {
      if (s.set > 1) s.set -= 1;
      else if (s.block > 0) {
        s.block -= 1;
        s.set = blocks[s.block]?.sets ?? 1;
      }
      s.phase = "ready";
      break;
    }
    case "restart":
      s.set = 1;
      s.phase = "ready";
      break;
    case "finish":
      s.phase = "done";
      break;
    default:
      break; // explain, chat, repeat, pause, resume, ask: nothing moves
  }

  if (s.phase === "done") {
    return { state: s, restSec: 0, next: line(lang, "sessionDone") };
  }

  const nb = blocks[s.block];
  const nex = nb ? getExercise(nb.exerciseId) : undefined;
  const next =
    nex && nb
      ? line(
          lang,
          "nextSet",
          { ex: nameIn(nex, lang), set: s.set, sets: nb.sets, ...doseVars(nb.reps, nb.unit, lang) },
          { ex: nameEn(nex), set: s.set, sets: nb.sets, ...doseVars(nb.reps, nb.unit, "en") },
        )
      : null;

  return { state: s, restSec, next };
}

/* ============================================================================
 * 4. OFFLINE COACH
 * ========================================================================== */

const PAIN_WORDS = ["vali", "valikk", "nog", "kuth", "vedhanai", "வலி", "நோக", "குத்த", "pain", "hurt", "ache", "sore", "dard", "noppi", "nove", "vedana"];
const FINISH_WORDS = ["end workout", "stop workout", "stop the session", "finish the session", "end session"];
const NEXT_EX_WORDS = ["next exercise", "next one", "finish this", "done with this", "change exercise", "next", "finish", "finished", "done"];
const PAUSE_WORDS = ["stop", "pause", "wait", "hold on", "நிறுத்து", "ruko", "aagu", "nilsi", "nirthu", "aap"];
const RESUME_WORDS = ["go", "start", "resume", "ready", "continue", "yes", "ok", "சரி", "போ", "chalo", "poday", "hogi", "pokuka"];
const WHY_WORDS = ["why", "how do i", "how to", "what does", "position", "form", "ஏன்", "எப்படி", "kaise", "ela", "hege", "engane"];
const SWAP_WORDS = ["different exercise", "swap", "change it", "bored", "vera", "maathu", "வேற", "மாத்து", "doosra", "vere", "bere"];
const REPEAT_WORDS = ["repeat", "again", "didn't hear", "did not hear", "thirumba", "கேட்கல"];

function jointsFromText(text: string): string[] {
  const t = text.toLowerCase();
  const joints: string[] = [];
  if (/(muzhangal|muzhangaal|முழங்கால்|knee|ghutna|mokaalu|mone|munnu)/.test(t)) joints.push("knee");
  if (/(mudhugu|முதுகு|back|iduppu|இடுப்பு|peeth|vipu|benu|muthu)/.test(t)) joints.push("back", "hip");
  if (/(thol|தோள்|shoulder|kandhe|bhuja|thol)/.test(t)) joints.push("shoulder");
  if (/(maarbu|மார்பு|chest|seene|gundelu|ede)/.test(t)) joints.push("chest");
  if (/(muzhangai|முழங்கை|elbow|kohni|mochha|mone|munnu)/.test(t)) joints.push("elbow");
  if (/(kendai|கெண்டை|ankle|kanukkaal|கணுக்கால்)/.test(t)) joints.push("ankle");
  return joints;
}

const REP_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  onnu: 1, onru: 1, rendu: 2, randu: 2, moonu: 3, naalu: 4, anju: 5, aindhu: 5,
  aaru: 6, ezhu: 7, ettu: 8, onbadhu: 9, pathu: 10, patthu: 10, paththu: 10,
  irubadhu: 20, irupathu: 20, ek: 1, do: 2, teen: 3, chaar: 4, paanch: 5, chhe: 6,
  saat: 7, aath: 8, nau: 9, das: 10, oka: 1, moodu: 3, naalugu: 4,
  aidu: 5, edu: 7, enimidi: 8, tommidi: 9, padi: 10, ondu: 1, eradu: 2,
  mooru: 3, naalku: 4, aidhu: 5, elu: 7, entu: 8, ombattu: 9, hattu: 10,
  ஒன்னு: 1, ரெண்டு: 2, மூணு: 3, நாலு: 4, அஞ்சு: 5, ஆறு: 6, ஏழு: 7, எட்டு: 8,
  ஒன்பது: 9, பத்து: 10, இருபது: 20,
};

export function parseRepsFromText(text: string): number | null {
  if (!text) return null;
  const digits = text.match(/\d{1,3}/);
  if (digits) return clamp(Number(digits[0]), 0, 200);

  const lower = text.toLowerCase();
  for (const [word, value] of Object.entries(REP_WORDS)) {
    const pattern = new RegExp(`(^|[^a-z\\u0900-\\u0d7f])${word}([^a-z\\u0900-\\u0d7f]|$)`, "i");
    if (pattern.test(lower)) return value;
  }
  return null;
}

function fallbackTurn(state: SessionState, said: string, lang: Lang): CoachTurn {
  const t = said.toLowerCase();
  const has = (words: string[]) => words.some((w) => t.includes(w));
  const block = currentBlock(state);
  const ex = block ? getExercise(block.exerciseId) : undefined;
  const exName = ex ? nameIn(ex, lang) : "";
  const exEn = ex ? nameEn(ex) : "";
  const names = { ex: exName, ...doseVars(block?.reps ?? "10", block?.unit, lang) };
  const namesEn = { ex: exEn, ...doseVars(block?.reps ?? "10", block?.unit, "en") };

  const make = (intent: Intent, l: { en: string; ta: string }, reps: number | null = null): CoachTurn => ({
    intent,
    reps,
    swap_to: null,
    note_en: null,
    reply_en: l.en,
    reply_spoken: l.ta,
    source: "fallback",
  });

  if (has(PAIN_WORDS)) return make("pain", line(lang, "pain"));
  if (has(FINISH_WORDS)) return make("finish", line(lang, "finish"));

  // A number is unambiguous: it is a rep count, whatever else she said with it.
  const reps = parseRepsFromText(said);
  if (reps !== null) return make("log_set", line(lang, "logged", doseVars(reps, block?.unit, lang)), reps);

  if (has(NEXT_EX_WORDS))
    return make("next_exercise", line(lang, "nextExercise", { ex: exName }, { ex: exEn }));
  if (has(SWAP_WORDS)) return make("swap", line(lang, "swap"));
  if (has(WHY_WORDS))
    return make("explain", {
      en: ex ? `${ex.steps.setup} ${ex.steps.avoid ? `Avoid: ${ex.steps.avoid}` : ""}` : "Keep the form clean.",
      ta: ex ? `${patternCue(lang, ex.pattern)}` : patternCue(lang, "core"),
    });
  if (has(REPEAT_WORDS)) return make("repeat", line(lang, "repeat", names, namesEn));
  if (has(PAUSE_WORDS)) return make("pause", line(lang, "paused"));
  if (has(RESUME_WORDS)) return make("resume", line(lang, "resumed"));

  return make("chat", line(lang, "chat"));
}

export { SarvamError, isLang };
