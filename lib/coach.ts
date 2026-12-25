import { alternativesFor, catalogForPrompt, getExercise } from "./exercises";
import { LINES, asLine, line, type Line } from "./lines";
import { chatJson, hasSarvamKey, MODELS, SarvamError, type ChatMessage } from "./sarvam";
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

const PLAN_SYSTEM = `You are Udan, a Tamil-speaking gym coach in Tamil Nadu, India.
You build ONE training session for a real person who will do it right now, in a gym or at home.

RULES
- Choose exercises ONLY from the catalog. Copy the id exactly.
- 3 to 5 blocks, in this order: warm-up, main lift, second main lift, accessory, core.
- sets: 2 to 4. reps: a short string like "8-10", "12", or "30 sec" for holds.
- restSec: 45 to 90.
- load_en: a 2-4 word English hint about the weight, or "" when it is bodyweight.
- If LAST SESSION is given, make today slightly harder than it: one more set, or 2 more reps, or a heavier hint. Say that in focus_en.
- Respect the equipment and the time limit the user mentions in the goal.

TWO LANGUAGES - every text field comes in two forms, and they must say the SAME thing:
- title_en, focus_en, load_en: plain English, for the screen.
- title_ta, focus_ta: the same words in Tamil script, because a Tamil voice model reads them aloud.
- Keep both short. Title is 2-4 words. Focus is one sentence under 90 characters.
- Gym words stay as gym words in both: squat, set, rep, rest, bench press.

CATALOG (id | name | group | equipment | joints)
${catalogForPrompt()}

Return ONLY this JSON object, nothing else:
{"title_en":"","title_ta":"","focus_en":"","focus_ta":"","blocks":[{"exerciseId":"","sets":3,"reps":"10","restSec":60,"load_en":""}]}`;

interface RawPlan {
  title_en?: string;
  title_ta?: string;
  focus_en?: string;
  focus_ta?: string;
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

function normalizePlan(raw: RawPlan): SessionPlan | null {
  const blocks: PlanItem[] = [];
  for (const b of raw.blocks || []) {
    const id = String(b.exerciseId || "").trim();
    const ex = getExercise(id);
    if (!ex) continue;
    if (blocks.some((x) => x.exerciseId === id)) continue;
    blocks.push({
      exerciseId: id,
      sets: clamp(Number(b.sets ?? 3), 2, 5),
      reps: String(b.reps || "10").slice(0, 12),
      restSec: clamp(Number(b.restSec ?? 60), 20, 180),
      load_en: String(b.load_en || b.load || "").slice(0, 40),
    });
    if (blocks.length >= 6) break;
  }
  if (blocks.length < 3) return null;

  const title = asLine({ en: raw.title_en, ta: raw.title_ta }, line("Today's session", "இன்னிக்கு செஷன்"));
  const focus = asLine(
    { en: raw.focus_en, ta: raw.focus_ta },
    line("Start easy, focus on form.", "மெதுவா ஆரம்பிச்சு, ஃபார்ம்ல ஃபோகஸ் பண்ணுங்க."),
  );

  return {
    id: `plan_${Date.now()}`,
    title_en: title.en.slice(0, 60),
    title_ta: title.ta.slice(0, 80),
    focus_en: focus.en.slice(0, 140),
    focus_ta: focus.ta.slice(0, 160),
    blocks,
    createdAt: new Date().toISOString(),
    source: "ai",
  };
}

/* --- offline plan: used if the model fails, or if there is no key yet ------- */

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

const GROUP_TITLES: Record<string, { en: string; ta: string; focus_en: string; focus_ta: string }> = {
  legs: {
    en: "Leg day",
    ta: "கால் டே",
    focus_en: "Quads, glutes, calves. Keep the form clean.",
    focus_ta: "தொடை, குளூட், கெண்டைக்கால். ஃபார்ம்ல ஃபோகஸ் பண்ணுங்க.",
  },
  push: {
    en: "Chest & shoulders",
    ta: "மார்பு + தோள்",
    focus_en: "Chest, shoulders, triceps.",
    focus_ta: "மார்பு, தோள்பட்டை, ட்ரைசெப்ஸ்.",
  },
  pull: {
    en: "Back & arms",
    ta: "முதுகு + கை",
    focus_en: "Back width, biceps, shoulder health.",
    focus_ta: "முதுகு அகலம், பைசெப்ஸ், தோள் ஆரோக்கியம்.",
  },
  core: {
    en: "Core day",
    ta: "கோர் டே",
    focus_en: "Abs and mid-body stability.",
    focus_ta: "வயிறு மற்றும் நடு உடம்பு ஸ்டெபிலிட்டி.",
  },
  full: {
    en: "Full body",
    ta: "ஃபுல் பாடி",
    focus_en: "Whole body in one session. Start easy.",
    focus_ta: "ஒரு செஷன்ல முழு உடம்பும். மெதுவா ஆரம்பிங்க.",
  },
};

export function fallbackPlan(goal: string): SessionPlan {
  const group = detectGroup(goal);
  const ids = FALLBACK_SETS[group];
  const meta = GROUP_TITLES[group];
  return {
    id: `plan_${Date.now()}`,
    title_en: meta.en,
    title_ta: meta.ta,
    focus_en: meta.focus_en,
    focus_ta: meta.focus_ta,
    blocks: ids.map((id, i) => {
      const ex = getExercise(id)!;
      const isCore = ex.group === "core";
      return {
        exerciseId: id,
        sets: i === 0 ? 2 : 3,
        reps: isCore ? "30 sec" : "10",
        restSec: isCore ? 45 : 60,
        load_en: ex.equipment === "none" ? "" : "Moderate weight",
      };
    }),
    createdAt: new Date().toISOString(),
    source: "fallback",
  };
}

export async function buildPlan(goal: string, history: HistoryEntry[]): Promise<SessionPlan> {
  const cleanGoal = goal.trim().slice(0, 500) || "Full body workout, 30 minutes";
  if (!hasSarvamKey()) return fallbackPlan(cleanGoal);

  const last = history[history.length - 1];
  const lastSession = last
    ? `${last.date} - ${last.title_en}: ${last.exercises
        .map((e) => `${e.name_en} best ${e.reps} reps`)
        .join("; ")}. Total ${last.totalSets} sets, ${last.totalReps} reps.`
    : "none (first session)";

  const messages: ChatMessage[] = [
    { role: "system", content: PLAN_SYSTEM },
    {
      role: "user",
      content: `USER GOAL: ${cleanGoal}\nLAST SESSION: ${lastSession}\nTODAY: ${new Date().toDateString()}`,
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
    return normalizePlan(raw) ?? fallbackPlan(cleanGoal);
  } catch (err) {
    console.error("buildPlan failed:", err instanceof Error ? err.message : err);
    return fallbackPlan(cleanGoal);
  }
}

/* ============================================================================
 * 2. THE LIVE COACHING TURN
 * ========================================================================== */

const COACH_SYSTEM = `You are Udan, a Tamil-speaking gym coach. The user is mid-workout, hands on a bar, listening to you through a speaker. You cannot see her.

RULES FOR WHAT SHE HEARS
- Spoken Tamil, casual, warm, like a coach standing next to her. Use the "neenga" form.
- ONE or TWO short sentences. No lists, no brackets, no emoji. It is read aloud.
- reply_ta is Tamil script, because a Tamil voice model speaks it. Under 140 characters.
- reply_en is THE SAME SENTENCE in plain English, for the screen. Under 120 characters.
  They must mean exactly the same thing.
- note_en is one short extra English line for the screen, or null.

PICK EXACTLY ONE INTENT
- "log_set": she finished the set and told you how many reps. Put the number in reps.
- "skip": she wants to skip this set or this exercise.
- "swap": she wants a different exercise, or the machine is busy. swap_to = an id from SWAP CANDIDATES.
- "pain": something hurts. swap_to = a candidate that avoids that body part, or null. Tell her to stop that movement now.
- "explain": she asked why an exercise is there or what it does. Answer it, change nothing.
- "finish": she wants to stop the session.
- "repeat": she did not hear you.
- "chat": anything else (a question, a joke, "how many left").

SAFETY
- Never diagnose, never give medical advice.
- Sharp pain, chest pain or back pain: tell her to stop the session, not just the exercise.
- Never push through pain. Ever.

Return ONLY this JSON object, nothing else:
{"reply_en":"","reply_ta":"","intent":"","reps":null,"swap_to":null,"note_en":null}`;

interface RawTurn {
  reply_en?: string;
  reply_ta?: string;
  intent?: string;
  reps?: number | string | null;
  swap_to?: string | null;
  note_en?: string | null;
}

const INTENTS: Intent[] = ["log_set", "skip", "explain", "swap", "pain", "finish", "chat", "repeat"];

function fallbackFor(intent: Intent): Line {
  switch (intent) {
    case "pain":
      return LINES.pain;
    case "swap":
      return LINES.swap;
    case "finish":
      return LINES.finish;
    case "skip":
      return LINES.skip(null, false);
    case "explain":
      return LINES.explainFallback(null);
    default:
      return LINES.chat;
  }
}

function normalizeTurn(raw: RawTurn): CoachTurn {
  const intent = (INTENTS.includes(raw.intent as Intent) ? raw.intent : "chat") as Intent;
  const repsNum = raw.reps === null || raw.reps === undefined ? null : Number(raw.reps);

  // One line, two languages. If the model gave only one, the other comes from
  // the canned line for that intent, so the screen and the voice never end up
  // saying unrelated things.
  const safe = asLine({ en: raw.reply_en, ta: raw.reply_ta }, fallbackFor(intent));

  return {
    reply_en: safe.en.slice(0, 300),
    reply_ta: safe.ta.slice(0, 300),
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

export async function coachTurn(input: CoachInput): Promise<CoachResponse> {
  const { state, said } = input;
  const block = currentBlock(state);

  if (state.phase === "done" || !block) {
    const turn: CoachTurn = {
      reply_en: LINES.sessionOver.en,
      reply_ta: LINES.sessionOver.ta,
      intent: "finish",
      reps: null,
      swap_to: null,
      note_en: null,
      source: "fallback",
    };
    return { turn, state, restSec: 0, next: null, current: null };
  }

  const ex = getExercise(block.exerciseId)!;
  const candidates = swapCandidates(state);

  let turn: CoachTurn;

  if (!hasSarvamKey()) {
    turn = fallbackTurn(state, said);
  } else {
    const stateBlock = `CURRENT
Exercise: ${ex.name_en} (${ex.name_ta})
Set ${state.set} of ${block.sets}, target ${block.reps} reps, rest ${block.restSec}s
Why it is here: ${ex.why_en}
${sessionLine(state)}

SWAP CANDIDATES (id | name | joints)
${candidates.map((c) => `${c.id} | ${c.name_en} | ${c.joints.join(",")}`).join("\n")}`;

    const messages: ChatMessage[] = [{ role: "system", content: `${COACH_SYSTEM}\n\n${stateBlock}` }];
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
      turn = normalizeTurn(raw);
    } catch (err) {
      console.error("coachTurn failed:", err instanceof Error ? err.message : err);
      turn = fallbackTurn(state, said);
    }
  }

  // The model may not return reps even when she clearly said a number.
  if (turn.intent === "log_set" && turn.reps === null) {
    const parsed = parseRepsFromText(said);
    if (parsed !== null) turn.reps = parsed;
  }

  // A swap the model invented is not allowed.
  if (turn.intent === "swap" || turn.intent === "pain") {
    const valid = candidates.some((c) => c.id === turn.swap_to);
    if (!valid) {
      const avoid = turn.intent === "pain" ? jointsFromText(said) : [];
      const pick = swapCandidates(state, avoid)[0] || candidates[0];
      turn.swap_to = pick ? pick.id : null;
    }
  }

  const { state: nextState, restSec, next } = applyTurn(state, turn, said);
  const nb = currentBlock(nextState);
  const nex = nb ? getExercise(nb.exerciseId) : undefined;

  return {
    turn,
    state: nextState,
    restSec,
    next,
    current:
      nex && nb
        ? {
            name_en: nex.name_en,
            name_ta: nex.name_ta,
            set: nextState.set,
            sets: nb.sets,
            reps: nb.reps,
            cue_en: nex.cue_en,
            cue_ta: nex.cue_ta,
            why_en: nex.why_en,
            why_ta: nex.why_ta,
          }
        : null,
  };
}

/* ============================================================================
 * 3. STATE MACHINE - the server decides the session, never the model
 * ========================================================================== */

/**
 * The Skip and Finish buttons. No model call: these must be instant and must
 * never fail, so they are handled right here.
 */
export function quickAction(state: SessionState, action: "skip" | "finish"): CoachResponse {
  const block = currentBlock(state);
  const ex = block ? getExercise(block.exerciseId) : undefined;
  const lastBlock = state.block >= state.plan.blocks.length - 1;

  const said: Line =
    action === "finish"
      ? LINES.finish
      : LINES.skip(ex ? { en: ex.name_en, ta: ex.name_ta } : null, lastBlock);

  const turn: CoachTurn = {
    reply_en: said.en,
    reply_ta: said.ta,
    intent: action,
    reps: null,
    swap_to: null,
    note_en: null,
    source: "fallback",
  };

  const { state: nextState, restSec, next } = applyTurn(state, turn);
  const nb = currentBlock(nextState);
  const nex = nb ? getExercise(nb.exerciseId) : undefined;

  return {
    turn,
    state: nextState,
    restSec,
    next,
    current:
      nex && nb
        ? {
            name_en: nex.name_en,
            name_ta: nex.name_ta,
            set: nextState.set,
            sets: nb.sets,
            reps: nb.reps,
            cue_en: nex.cue_en,
            cue_ta: nex.cue_ta,
            why_en: nex.why_en,
            why_ta: nex.why_ta,
          }
        : null,
  };
}

export function applyTurn(
  state: SessionState,
  turn: CoachTurn,
  said = "",
): { state: SessionState; restSec: number; next: Line | null } {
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

  switch (turn.intent) {
    case "log_set": {
      const reps = turn.reps ?? parseRepsFromText(said) ?? 0;
      s.log.push({ block: s.block, set: s.set, reps, at: new Date().toISOString() });
      advance();
      break;
    }
    case "skip":
      advance();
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
    case "finish":
      s.phase = "done";
      break;
    default:
      break; // explain, chat, repeat: nothing moves
  }

  if (s.phase === "done") {
    return { state: s, restSec: 0, next: LINES.sessionDone };
  }

  const nb = blocks[s.block];
  const nex = nb ? getExercise(nb.exerciseId) : undefined;
  const next =
    nex && nb ? LINES.nextSet({ en: nex.name_en, ta: nex.name_ta }, s.set, nb.reps, nb.sets) : null;

  return { state: s, restSec, next };
}

/* ============================================================================
 * 4. OFFLINE COACH - keeps the session alive if Sarvam is down or has no key
 * ========================================================================== */

const PAIN_WORDS = ["vali", "valikk", "nog", "kuth", "vedhanai", "வலி", "நோக", "குத்த", "pain", "hurt", "ache", "sore", "hurts"];
const FINISH_WORDS = ["niruthu", "podhum", "mudichidu", "நிறுத்து", "போதும்", "முடிச்சிடு", "stop", "finish", "quit", "done for"];
const WHY_WORDS = ["yen", "edhukku", "ethukku", "ஏன்", "எதுக்கு", "why", "what does", "what is this"];
const SWAP_WORDS = ["vera", "maathu", "மாத்து", "வேற", "change", "swap", "different", "bored"];
const REPEAT_WORDS = ["thirumba", "ketkala", "கேட்கல", "repeat", "again", "didn't hear", "did not hear"];

function jointsFromText(text: string): string[] {
  const t = text.toLowerCase();
  const joints: string[] = [];
  if (/(muzhangal|muzhangaal|முழங்கால்|knee)/.test(t)) joints.push("knee");
  if (/(mudhugu|முதுகு|back|iduppu|இடுப்பு|lower back)/.test(t)) joints.push("back", "hip");
  if (/(thol|தோள்|shoulder)/.test(t)) joints.push("shoulder");
  if (/(maarbu|மார்பு|chest)/.test(t)) joints.push("chest");
  if (/(muzhangai|முழங்கை|elbow)/.test(t)) joints.push("elbow");
  if (/(kendai|கெண்டை|ankle|kanukkaal|கணுக்கால்)/.test(t)) joints.push("ankle");
  return joints;
}

const REP_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  onnu: 1, onru: 1, rendu: 2, randu: 2, moonu: 3, naalu: 4, anju: 5, aindhu: 5,
  aaru: 6, ezhu: 7, ettu: 8, onbadhu: 9, pathu: 10, patthu: 10, paththu: 10,
  irubadhu: 20, irupathu: 20,
  ஒன்னு: 1, ரெண்டு: 2, மூணு: 3, நாலு: 4, அஞ்சு: 5, ஆறு: 6, ஏழு: 7, எட்டு: 8,
  ஒன்பது: 9, பத்து: 10, இருபது: 20,
};

export function parseRepsFromText(text: string): number | null {
  if (!text) return null;
  const digits = text.match(/\d{1,3}/);
  if (digits) return clamp(Number(digits[0]), 0, 200);

  const lower = text.toLowerCase();
  for (const [word, value] of Object.entries(REP_WORDS)) {
    const pattern = new RegExp(`(^|[^a-z\\u0b80-\\u0bff])${word}([^a-z\\u0b80-\\u0bff]|$)`, "i");
    if (pattern.test(lower)) return value;
  }
  return null;
}

function fallbackTurn(state: SessionState, said: string): CoachTurn {
  const t = said.toLowerCase();
  const has = (words: string[]) => words.some((w) => t.includes(w));
  const block = currentBlock(state);
  const ex = block ? getExercise(block.exerciseId) : undefined;
  const name = ex ? { en: ex.name_en, ta: ex.name_ta } : null;
  const base = { swap_to: null, note_en: null, source: "fallback" as const };

  const make = (intent: Intent, text: Line, reps: number | null = null): CoachTurn => ({
    ...base,
    intent,
    reps,
    reply_en: text.en,
    reply_ta: text.ta,
  });

  if (has(PAIN_WORDS)) return make("pain", LINES.pain);
  if (has(FINISH_WORDS)) return make("finish", LINES.finish);
  if (has(SWAP_WORDS)) return make("swap", LINES.swap);
  if (has(WHY_WORDS))
    return make("explain", LINES.explainFallback(ex ? { en: ex.why_en, ta: ex.why_ta } : null));
  if (has(REPEAT_WORDS)) return make("repeat", LINES.repeat(name, block?.reps ?? "10"));

  const reps = parseRepsFromText(said);
  if (reps !== null) return make("log_set", LINES.logged(reps), reps);

  return make("chat", LINES.chat);
}

export { SarvamError };
