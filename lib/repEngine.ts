/**
 * Rep counting, from joint angles.
 *
 * Not a model: a state machine per movement, driven by the angle at the joint
 * that actually does the work. The angle goes down through a threshold, then
 * comes back up through another, and that is one rep. Two thresholds instead of
 * one is what stops a shaky arm at the top from counting forty reps.
 *
 * It also judges three things it can judge honestly from the same angles:
 *  - depth: did the joint reach the bottom, or stop halfway (a partial),
 *  - tempo: how long the rep took, so it can call rushing,
 *  - evenness: how far apart the left and right angles were at the bottom.
 *
 * Pure geometry, no DOM, no MediaPipe types, so it can be tested with numbers.
 */

export interface Landmark {
  x: number;
  y: number;
  visibility?: number;
}

export type RepPattern = "press" | "squat" | "curl" | "row" | "lunge";

export interface RepConfig {
  /** Which angle drives the rep. */
  joint: "elbow" | "knee";
  /** Below this, she is in the working position. */
  down: number;
  /** Back above this, and the rep is complete. */
  up: number;
  /** Depth that counts as a full rep. Shallower than this is a partial. */
  full: number;
  /** Faster than this per rep is rushing. */
  fastMs: number;
}

/**
 * The two thresholds are deliberately far apart. `down` is "she has started the
 * movement", `full` is "she reached the bottom". A rep that crosses down but
 * never reaches full is a partial, and that is the feedback worth giving.
 */
export const REP_CONFIG: Record<RepPattern, RepConfig> = {
  press: { joint: "elbow", down: 130, up: 160, full: 95, fastMs: 700 },
  squat: { joint: "knee", down: 140, up: 160, full: 100, fastMs: 800 },
  lunge: { joint: "knee", down: 140, up: 160, full: 105, fastMs: 800 },
  curl: { joint: "elbow", down: 100, up: 150, full: 55, fastMs: 600 },
  row: { joint: "elbow", down: 110, up: 150, full: 70, fastMs: 650 },
};

export function isCounted(pattern: string): pattern is RepPattern {
  return pattern in REP_CONFIG;
}

const L = {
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

function angle(a?: Landmark, b?: Landmark, c?: Landmark): number | null {
  if (!a || !b || !c) return null;
  if ((a.visibility ?? 1) < 0.4 || (b.visibility ?? 1) < 0.4 || (c.visibility ?? 1) < 0.4) return null;
  const ab = Math.atan2(b.y - a.y, b.x - a.x);
  const cb = Math.atan2(b.y - c.y, b.x - c.x);
  let deg = Math.abs(((ab - cb) * 180) / Math.PI);
  if (deg > 180) deg = 360 - deg;
  return deg;
}

/** The driving angle on each side, in degrees. */
export function jointAngles(
  lm: Landmark[],
  joint: "elbow" | "knee",
): { left: number | null; right: number | null } {
  if (joint === "elbow") {
    return {
      left: angle(lm[L.lShoulder], lm[L.lElbow], lm[L.lWrist]),
      right: angle(lm[L.rShoulder], lm[L.rElbow], lm[L.rWrist]),
    };
  }
  return {
    left: angle(lm[L.lHip], lm[L.lKnee], lm[L.lAnkle]),
    right: angle(lm[L.rHip], lm[L.rKnee], lm[L.rAnkle]),
  };
}

export type RepEvent =
  | { type: "rep"; count: number; ms: number; depth: number }
  | { type: "partial"; count: number; depth: number }
  | { type: "rushing"; ms: number }
  | { type: "uneven"; spread: number };

export interface Frame {
  /** The angle the machine is watching, averaged over the visible sides. */
  angle: number | null;
  /** "up" is the start position, "down" is the working position. */
  phase: "up" | "down" | "unknown";
  reps: number;
  partials: number;
  /** The deepest angle reached in the current or last rep. */
  depth: number | null;
  events: RepEvent[];
}

export class RepEngine {
  readonly config: RepConfig;
  private phase: "up" | "down" | "unknown" = "unknown";
  private reps = 0;
  private partials = 0;
  private downAt = 0;
  private minAngle: number | null = null;
  private maxSpread = 0;
  private lastRepAt = 0;
  private events: RepEvent[] = [];

  constructor(pattern: RepPattern) {
    this.config = REP_CONFIG[pattern];
  }

  reset(): void {
    this.phase = "unknown";
    this.reps = 0;
    this.partials = 0;
    this.downAt = 0;
    this.minAngle = null;
    this.maxSpread = 0;
    this.events = [];
  }

  get count(): number {
    return this.reps;
  }

  get partialCount(): number {
    return this.partials;
  }

  /** Feed one frame. Returns the events that happened on this frame. */
  update(lm: Landmark[] | null, now: number): Frame {
    this.events = [];
    if (!lm) {
      return { angle: null, phase: this.phase, reps: this.reps, partials: this.partials, depth: this.minAngle, events: [] };
    }

    const { left, right } = jointAngles(lm, this.config.joint);
    const parts = [left, right].filter((v): v is number => v !== null);
    if (parts.length === 0) {
      return { angle: null, phase: this.phase, reps: this.reps, partials: this.partials, depth: this.minAngle, events: [] };
    }
    // The deeper side drives the rep: a lopsided squat still reached depth, and
    // the lopsidedness is reported as its own fault rather than swallowed by an
    // average that says she never got down.
    const value = Math.min(...parts);

    if (left !== null && right !== null) {
      const spread = Math.abs(left - right);
      if (this.phase === "down") this.maxSpread = Math.max(this.maxSpread, spread);
    }

    if (this.phase === "unknown") {
      // Start in whichever position she is already in.
      this.phase = value < this.config.down ? "down" : "up";
      if (this.phase === "down") {
        this.downAt = now;
        this.minAngle = value;
      }
      return this.frame(value);
    }

    if (this.phase === "up" && value < this.config.down) {
      this.phase = "down";
      this.downAt = now;
      this.minAngle = value;
      this.maxSpread = 0;
    } else if (this.phase === "down") {
      if (this.minAngle === null || value < this.minAngle) this.minAngle = value;
      if (value > this.config.up) {
        const ms = Math.max(0, now - this.downAt);
        const depth = this.minAngle ?? value;
        // Half a degree of slack: a rep that lands exactly on the threshold is a
        // full rep, not a partial because of floating point.
        const full = depth <= this.config.full + 0.5;

        if (full) {
          this.reps += 1;
          this.events.push({ type: "rep", count: this.reps, ms, depth });
        } else {
          this.partials += 1;
          this.events.push({ type: "partial", count: this.partials, depth });
        }

        // One call per rep at most, and only on a rep that counted.
        if (full && ms < this.config.fastMs) {
          this.events.push({ type: "rushing", ms });
        }
        if (full && this.maxSpread > 20) {
          this.events.push({ type: "uneven", spread: Math.round(this.maxSpread) });
        }

        this.lastRepAt = now;
        this.phase = "up";
        this.minAngle = null;
        this.maxSpread = 0;
      }
    }

    return this.frame(value);
  }

  private frame(value: number): Frame {
    return {
      angle: Math.round(value),
      phase: this.phase,
      reps: this.reps,
      partials: this.partials,
      depth: this.minAngle === null ? null : Math.round(this.minAngle),
      events: this.events,
    };
  }

  get sinceLastRep(): number {
    return this.lastRepAt;
  }
}
