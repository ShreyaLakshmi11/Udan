import type { Lang, SpokenLang } from "./lang";

/**
 * Camera form checks.
 *
 * Pure geometry over MediaPipe pose landmarks, no React, no DOM, so it can be
 * reasoned about (and tested) on its own. Each exercise pattern gets two or
 * three things worth checking; everything else is ignored on purpose, because a
 * coach that comments on everything is noise.
 *
 * Every check is gated on landmark confidence and on the fault lasting a few
 * frames, so a single bad frame never produces a correction.
 */

export interface Pt {
  x: number;
  y: number;
  visibility?: number;
}

export type Landmarks = Pt[];

/** MediaPipe pose landmark indices we use. */
export const L = {
  nose: 0,
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHip: 23,
  rHip: 24,
  lKnee: 25,
  rKnee: 26,
  lAnkle: 27,
  rAnkle: 28,
};

export type IssueId =
  | "knee_in"
  | "shallow"
  | "back_round"
  | "elbow_flare"
  | "wrist_stack"
  | "torso_swing"
  | "elbow_drift"
  | "hip_sag";

export const ISSUE_TEXT: Record<IssueId, Record<SpokenLang, string>> = {
  knee_in: {
    ta: "முழங்கால் உள்ளே போகுது. கால் விரலை நோக்கி தள்ளுங்க.",
    hi: "Ghutne andar aa rahe hain. Unhe panje ki taraf dhakelo.",
    te: "Mokaalu lopalaiki vastunnayi. Kaalivelu vaipu tondandi.",
    kn: "Mone olage hoguttide. Kaal beral kade thalliri.",
    ml: "Muttu akathottu pokunnu. Kaal viralilekku thalluka.",
  },
  shallow: {
    ta: "இன்னும் கொஞ்சம் கீழ போங்க. ஃபுல் ரேஞ்ச் வேணும்.",
    hi: "Thoda aur neeche jao. Poora range chahiye.",
    te: "Inka konchem kinda ki vellandi. Full range kavali.",
    kn: "Innu swalpa kelage hogi. Poora range beku.",
    ml: "Innu kurachu thazhe pokuka. Poora range venam.",
  },
  back_round: {
    ta: "முதுகு வளையுது. நேரா வச்சு இடுப்பை தள்ளுங்க.",
    hi: "Peeth jhuk rahi hai. Seedha rakho, hips peeche.",
    te: "Vipu vangutondi. Neraga unchandi, hips venakki.",
    kn: "Benu bagiyuttide. Neraagi ittu, hips hindakke.",
    ml: "Muthu valayunnu. Nere aayi vekkuka, hip pinneottu.",
  },
  elbow_flare: {
    ta: "முழங்கை பக்கவாட்டுல போகுது. உடம்போடு சேர்த்து வைங்க.",
    hi: "Kohni bahar ja rahi hai. Shareer ke paas rakho.",
    te: "Mochha pakkaki potundi. Deham daggaraga unchandi.",
    kn: "Mone pakkakke hoguttide. Dehada hatthira ittu.",
    ml: "Munnu purathottu pokunnu. Shareerathodu cherthu vekkuka.",
  },
  wrist_stack: {
    ta: "மணிக்கட்டு முழங்கைக்கு நேரா வைங்க.",
    hi: "Kalaai kohni ke seedh mein rakho.",
    te: "Mani mochhaku neraga unchandi.",
    kn: "Manikattu monake neraagi irali.",
    ml: "Kai munnuvinu nere aayi vekkuka.",
  },
  torso_swing: {
    ta: "உடம்பை ஆட்டாதீங்க. முதுகால இழுங்க.",
    hi: "Shareer ko mat jhulao. Peeth se kheencho.",
    te: "Deham uyyaladakandi. Vipu tho laagandi.",
    kn: "Deha aadadiru. Benininda eledu.",
    ml: "Shareeram aattaruthu. Muthil ninnu valikkuka.",
  },
  elbow_drift: {
    ta: "முழங்கை முன்னாடி போகுது. இடத்துல வைங்க.",
    hi: "Kohni aage ja rahi hai. Usee jagah rakho.",
    te: "Mochha munduku potundi. Ade chota unchandi.",
    kn: "Mone munde hoguttide. Ade jagadalli ittu.",
    ml: "Munnu munnotto pokunnu. Ate sthalathu vekkuka.",
  },
  hip_sag: {
    ta: "இடுப்பு தொங்குது. வயிற்றை இறுக்கி மேல தூக்குங்க.",
    hi: "Hips gir rahe hain. Pet kaso aur upar uthao.",
    te: "Hips kinda padutunnayi. Kadupu tight chesi paiki etthandi.",
    kn: "Hips kelage bilutide. Hotte tight madri, mele ettiri.",
    ml: "Hip thazhe pokunnu. Vayaru tight aakki mele uyarthuka.",
  },
};

/** Short English label for the screen, one per issue. */
export const ISSUE_EN: Record<IssueId, string> = {
  knee_in: "Knees caving in",
  shallow: "Not deep enough",
  back_round: "Back rounding",
  elbow_flare: "Elbows flaring out",
  wrist_stack: "Wrist not stacked over the elbow",
  torso_swing: "Swinging the torso",
  elbow_drift: "Elbow drifting forward",
  hip_sag: "Hips sagging",
};

/** English uses the ISSUE_EN wording that is already written for the screen. */
export function issueText(issue: IssueId, lang: Lang): string {
  if (lang === "en") return ISSUE_EN[issue] ?? "";
  return ISSUE_TEXT[issue]?.[lang] ?? ISSUE_TEXT[issue]?.ta ?? "";
}

export const NO_PERSON_TEXT: Record<SpokenLang, string> = {
  ta: "கேமரால உங்கள தெரியல. கொஞ்சம் பின்னாடி நில்லுங்க.",
  hi: "Camera mein aap nahi dikh rahe. Thoda peeche khade ho jao.",
  te: "Camera lo meeru kanipistaledu. Konchem venakki nilabadandi.",
  kn: "Camera nalli neevu kanisuttilla. Swalpa hindakke nilli.",
  ml: "ക്യാമറയിൽ നിങ്ങളെ കാണുന്നില്ല. അൽപ്പം പിന്നോട്ട് നിൽക്കൂ.",
};

function vis(p?: Pt): number {
  return p?.visibility ?? 1;
}

function mid(a: Pt, b: Pt): Pt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, visibility: Math.min(vis(a), vis(b)) };
}

function angle(a: Pt, b: Pt, c: Pt): number {
  const ab = Math.atan2(b.y - a.y, b.x - a.x);
  const cb = Math.atan2(b.y - c.y, b.x - c.x);
  let deg = Math.abs(((ab - cb) * 180) / Math.PI);
  if (deg > 180) deg = 360 - deg;
  return deg;
}

/** Enough of the body visible to judge anything at all. */
export function personVisible(lm: Landmarks): boolean {
  const need = [L.lShoulder, L.rShoulder, L.lHip, L.rHip];
  return need.every((i) => lm[i] && vis(lm[i]) > 0.5);
}

/** How much of the body the camera can actually see. */
export interface Framing {
  body: "none" | "upper" | "full";
  /** 0..1, from the joints that matter for judging a rep */
  confidence: number;
}

/**
 * What the camera can see, in words the screen can use.
 *
 * "Whole body" means the ankles are there too, which is the difference between a
 * camera that can count a squat and one that cannot.
 */
export function framing(lm: Landmarks | null): Framing {
  if (!lm || !personVisible(lm)) return { body: "none", confidence: 0 };
  const ankles = [L.lAnkle, L.rAnkle].filter((i) => lm[i] && vis(lm[i]) > 0.4).length;
  const knees = [L.lKnee, L.rKnee].filter((i) => lm[i] && vis(lm[i]) > 0.4).length;
  const confidence =
    [L.lShoulder, L.rShoulder, L.lHip, L.rHip, L.lKnee, L.rKnee, L.lAnkle, L.rAnkle].reduce(
      (n, i) => n + vis(lm[i]),
      0,
    ) / 8;
  if (ankles >= 1 && knees >= 1) return { body: "full", confidence };
  return { body: "upper", confidence };
}

/** Patterns that are judged from the legs, so the feet have to be in frame. */
export function needsLegs(pattern: string): boolean {
  return pattern === "squat" || pattern === "lunge" || pattern === "hinge" || pattern === "calf";
}

export interface CheckResult {
  issues: IssueId[];
  /** 0..1 how sure the geometry is, from landmark confidence */
  confidence: number;
  /** true when the body is in the loaded part of the rep */
  inRep: boolean;
  /** average knee angle, for judging squat depth across a whole rep */
  kneeAngle: number | null;
}

/**
 * Judge one frame. `pattern` comes from the exercise catalog.
 * Only faults that are both visible and past their threshold come back.
 */
export function checkFrame(lm: Landmarks, pattern: string): CheckResult {
  const issues: IssueId[] = [];
  if (!personVisible(lm)) return { issues, confidence: 0, inRep: false, kneeAngle: null };

  const ls = lm[L.lShoulder];
  const rs = lm[L.rShoulder];
  const lh = lm[L.lHip];
  const rh = lm[L.rHip];
  const lk = lm[L.lKnee];
  const rk = lm[L.rKnee];
  const la = lm[L.lAnkle];
  const ra = lm[L.rAnkle];
  const le = lm[L.lElbow];
  const re = lm[L.rElbow];
  const lw = lm[L.lWrist];
  const rw = lm[L.rWrist];

  const shoulder = mid(ls, rs);
  const hip = mid(lh, rh);
  const knee = lk && rk ? mid(lk, rk) : undefined;
  const ankle = la && ra ? mid(la, ra) : undefined;
  const elbow = le && re ? mid(le, re) : undefined;
  const wrist = lw && rw ? mid(lw, rw) : undefined;

  const confidence =
    [shoulder, hip, knee, ankle, elbow, wrist].reduce((n, p) => n + (p ? vis(p) : 0), 0) / 6;

  const width = Math.max(0.05, Math.abs(ls.x - rs.x));
  const torsoAngle = Math.abs(
    (Math.atan2(hip.x - shoulder.x, shoulder.y - hip.y) * 180) / Math.PI,
  );

  const kneeAngle =
    lh && lk && la && rh && rk && ra
      ? (angle(lh, lk, la) + angle(rh, rk, ra)) / 2
      : null;

  // "inRep" is the loaded half of the movement. Which joint says that depends on
  // the exercise, so each pattern gets its own signal.
  let inRep = false;
  switch (pattern) {
    case "squat":
    case "lunge":
    case "calf":
      inRep = kneeAngle !== null && kneeAngle < 145;
      break;
    case "hinge":
      inRep = torsoAngle > 35;
      break;
    case "press":
      inRep = Boolean(wrist && shoulder && wrist.y > shoulder.y - 0.02);
      break;
    case "pull":
      inRep = Boolean(wrist && shoulder && wrist.y < shoulder.y + 0.02);
      break;
    case "curl":
      inRep = Boolean(wrist && elbow && wrist.y > elbow.y - 0.02);
      break;
    case "raise":
      inRep = Boolean(wrist && shoulder && wrist.y > shoulder.y);
      break;
    default:
      inRep = false;
  }

  switch (pattern) {
    case "squat": {
      if (lk && rk && la && ra) {
        const lIn = lk.x - la.x;
        const rIn = ra.x - rk.x;
        if (lIn < -0.06 * width || rIn < -0.06 * width) issues.push("knee_in");
      }
      break;
    }
    case "lunge": {
      if (lk && rk && la && ra) {
        const lIn = lk.x - la.x;
        const rIn = ra.x - rk.x;
        if (lIn < -0.06 * width || rIn < -0.06 * width) issues.push("knee_in");
      }
      break;
    }
    case "hinge": {
      if (torsoAngle > 55) issues.push("back_round");
      break;
    }
    case "press": {
      if (le && lw && re && rw) {
        const flare = angle(ls, le, lw) + angle(rs, re, rw);
        if (flare < 120) issues.push("elbow_flare");
        if (Math.abs(lw.x - le.x) > 0.35 * width || Math.abs(rw.x - re.x) > 0.35 * width)
          issues.push("wrist_stack");
      }
      break;
    }
    case "pull": {
      if (torsoAngle > 30) issues.push("torso_swing");
      break;
    }
    case "curl": {
      if (le && lw && Math.abs(lw.x - le.x) > 0.3 * width) issues.push("elbow_drift");
      break;
    }
    case "core": {
      if (ankle && hip && shoulder) {
        const lineY = shoulder.y + ((ankle.y - shoulder.y) * (hip.x - shoulder.x)) / Math.max(0.01, ankle.x - shoulder.x);
        if (hip.y > lineY + 0.045) issues.push("hip_sag");
      }
      break;
    }
    case "calf": {
      break;
    }
    default:
      break;
  }

  return { issues, confidence, inRep, kneeAngle };
}

/**
 * Rep counter: counts a rep each time the body goes down and comes back up.
 * Hysteresis keeps a shaky camera from double counting.
 */
export class RepCounter {
  private phase: "up" | "down" = "up";
  private lastChange = 0;
  private minAngle = 180;
  count = 0;
  /** set when the rep just finished was too shallow, cleared on the next rep */
  lastRepShallow = false;

  update(inRep: boolean, now: number, kneeAngle: number | null = null): number {
    if (now - this.lastChange < 350) return this.count;

    if (this.phase === "up" && inRep) {
      this.phase = "down";
      this.minAngle = kneeAngle ?? 180;
      this.lastChange = now;
      return this.count;
    }

    if (this.phase === "down") {
      if (kneeAngle !== null) this.minAngle = Math.min(this.minAngle, kneeAngle);
      if (!inRep) {
        this.count += 1;
        this.lastRepShallow = this.minAngle > 135;
        this.phase = "up";
        this.lastChange = now;
      }
    }
    return this.count;
  }

  reset(): void {
    this.phase = "up";
    this.count = 0;
    this.lastChange = 0;
    this.minAngle = 180;
    this.lastRepShallow = false;
  }
}

/** Only complain about a fault that has been visible for a while. */
export class IssueDebouncer {
  private since = new Map<IssueId, number>();
  private lastSpoken = new Map<IssueId, number>();

  private holdMs: number;
  private cooldownMs: number;

  constructor(holdMs = 700, cooldownMs = 9000) {
    this.holdMs = holdMs;
    this.cooldownMs = cooldownMs;
  }

  /** Returns the one issue worth speaking about right now, if any. */
  update(issues: IssueId[], now: number): IssueId | null {
    for (const id of issues) {
      if (!this.since.has(id)) this.since.set(id, now);
    }
    for (const id of Array.from(this.since.keys())) {
      if (!issues.includes(id)) this.since.delete(id);
    }

    let pick: IssueId | null = null;
    for (const [id, at] of this.since) {
      if (now - at < this.holdMs) continue;
      const spokenAt = this.lastSpoken.get(id) ?? -Infinity;
      if (now - spokenAt < this.cooldownMs) continue;
      pick = id;
      break;
    }
    if (pick) this.lastSpoken.set(pick, now);
    return pick;
  }
}
