"use client";

import { useMemo, useState } from "react";
import BodyMap from "./BodyMap";
import VoiceInput from "./VoiceInput";
import EquipmentIcon from "./EquipmentIcon";
import { MUSCLES, focusTitle, labelFor, type Muscle } from "@/lib/muscles";
import { getExercise, nameEn } from "@/lib/exercises";
import type { GameStats } from "@/lib/gamify";
import type { HistoryEntry } from "@/lib/types";

const QUICK_GOALS = [
  "Leg day, 40 min",
  "Chest & shoulders",
  "Back & arms",
  "At home, no equipment",
  "Full body, 25 min",
];

/** Today as the first screen shows it: what is planned, and what is left. */
export interface TodayStrip {
  rest: boolean;
  done: boolean;
  title: string;
  total: number;
  setsDone: number;
  left: number;
  nudge: boolean;
}

/** What one muscle writes into the goal box: "Chest day". */
function goalFor(one: Muscle): string {
  return `${labelFor(one)} day`;
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * The first tab: what she is training, picked on a body, then handed to the
 * voice coach to build. The body map is the new part; everything under it is the
 * goal input the coach already used.
 */
export default function WorkoutsTab({
  name,
  goal,
  setGoal,
  focus,
  setFocus,
  onBuild,
  building,
  stats,
  history,
  onOpenHistory,
  onOpenPlan,
  error,
  onError,
  keyConfigured,
  today,
  onDismissNudge,
}: {
  name: string;
  goal: string;
  setGoal: (v: string) => void;
  focus: Muscle[];
  setFocus: (m: Muscle[]) => void;
  onBuild: () => void;
  building: boolean;
  stats: GameStats;
  history: HistoryEntry[];
  onOpenHistory: () => void;
  onOpenPlan: () => void;
  error: string | null;
  onError: (m: string) => void;
  keyConfigured: boolean;
  today: TodayStrip;
  onDismissNudge: () => void;
}) {
  const selected = useMemo(() => new Set(focus), [focus]);
  const [showAll, setShowAll] = useState(false);
  const last = history[history.length - 1];

  /** A tap on the body writes the goal: the box follows the map. */
  /**
   * One muscle at a time. A tap writes that muscle's goal and replaces whatever
   * the last tap wrote; tapping the lit muscle again lets go of it and empties
   * the box.
   */
  function toggle(m: Muscle) {
    const keep = selected.has(m) ? null : m;
    setFocus(keep ? [keep] : []);
    setGoal(keep ? goalFor(keep) : "");
  }

  /** Her own words win, and the map lets go of the claim it was making. */
  function setGoalFromText(text: string) {
    setGoal(text);
    if (focus.length) setFocus([]);
  }

  /** A quick pick is her words too, so the map lets go of its claim. */
  function pickQuick(q: string) {
    setGoalFromText(q);
  }

  const shown = showAll ? QUICK_GOALS : QUICK_GOALS.slice(0, 3);

  return (
    <div>
      <div className="greet">
        <h1 className="greet-title">
          {greeting()}
          {name ? `, ${name}` : ""}
        </h1>
        <p className="greet-sub">
          {focus.length ? `${focusTitle(focus)} today` : "Pick what you are training, or just say it"}
        </p>
      </div>

      <div className="today-strip">
        <div className="today-row">
          <span className="today-label">Today</span>
          <span className="today-plan">{today.title}</span>
        </div>
        <div className="today-line">
          {today.done
            ? `Done for today. ${Math.max(today.setsDone, today.total)} sets.`
            : today.rest
              ? "Rest day. Nothing planned. Walk, stretch, eat."
              : today.setsDone === 0
                ? `Not started yet. ${today.total} sets to go.`
                : today.left === 0
                  ? `All ${today.total} sets logged. Finish the session to count the day.`
                  : `${today.left} of ${today.total} sets left.`}
        </div>
        {!today.rest && !today.done && today.setsDone > 0 && (
          <div className="today-bar" aria-hidden="true">
            <i style={{ width: `${Math.round((today.setsDone / Math.max(1, today.total)) * 100)}%` }} />
          </div>
        )}
      </div>

      {today.nudge && (
        <div className="nudge">
          <span className="nudge-text">
            Still on today: {today.left} sets of {today.title}. Say a workout or start from Plan.
          </span>
          <button type="button" className="nudge-x" onClick={onDismissNudge}>
            Not today
          </button>
        </div>
      )}

      {!keyConfigured && (
        <div className="banner">
          <div>
            <strong>Sarvam key missing.</strong> Add <code>SARVAM_API_KEY</code> to <code>.env.local</code>{" "}
            or to your Vercel environment variables. The plan still builds; the voice needs it.
          </div>
        </div>
      )}

      {error && <div className="banner error">{error}</div>}

      <div className="section-head">
        <span className="section-title">Muscle focus</span>
        {focus.length > 0 && <span className="goal-note">{labelFor(focus[0])}</span>}
      </div>

      <BodyMap selected={selected} onToggle={toggle} />

      <div className="section-head">
        <span className="section-title">Today&apos;s goal</span>
        {goal && focus.length === 0 && <span className="goal-note">Your words</span>}
      </div>

      <div className="card">
        {/* The mic belongs with the box it fills, not up the page from it. */}
        <div className="goal-voice">
          <VoiceInput
            onText={setGoalFromText}
            onError={onError}
            disabled={building}
            title="Say your workout"
            name={name}
          />
          <span className="goal-voice-main">
            <span className="goal-voice-title">Say your workout</span>
            <span className="goal-voice-sub">
              {goal ? `"${goal}"` : "Tap the mic and talk. It fills this box in."}
            </span>
          </span>
        </div>
        <textarea
          className="textarea"
          value={goal}
          onChange={(e) => setGoalFromText(e.target.value)}
          placeholder="e.g. Leg day, 40 minutes, dumbbells only"
          aria-label="Today's goal"
        />
        <div className="chips" style={{ marginTop: 12 }}>
          {shown.map((q) => (
            <button key={q} type="button" className="chip" onClick={() => pickQuick(q)}>
              {q}
            </button>
          ))}
          {!showAll && (
            <button type="button" className="chip" onClick={() => setShowAll(true)}>
              More
            </button>
          )}
        </div>
      </div>

      <button type="button" className="btn btn-primary" onClick={onBuild} disabled={building}>
        {building ? <span className="spinner" aria-hidden="true" /> : null}
        {building ? "Building…" : "Build session"}
      </button>

      {stats.sessions > 0 && (
        <>
          <div className="section-head">
            <span className="section-title">This week</span>
            <button type="button" className="section-link" onClick={onOpenHistory}>
              History
            </button>
          </div>
          <div className="stats">
            <div className="stat">
              <div className="stat-num">{stats.sessions}</div>
              <div className="stat-label">Sessions</div>
            </div>
            <div className="stat">
              <div className="stat-num">{stats.streak}</div>
              <div className="stat-label">Day streak</div>
            </div>
            <div className="stat">
              <div className="stat-num">{stats.points}</div>
              <div className="stat-label">Points</div>
            </div>
          </div>
        </>
      )}

      <div className="section-head">
        <span className="section-title">This week&apos;s plan</span>
        <button type="button" className="section-link" onClick={onOpenPlan}>
          Open
        </button>
      </div>

      {last ? (
        <div className="card">
          <div className="row" style={{ paddingTop: 0 }}>
            <span>Last session</span>
            <span className="row-value">{last.title_en}</span>
          </div>
          <div className="row" style={{ paddingBottom: 0, borderBottom: 0 }}>
            <span>Logged</span>
            <span className="row-value">
              {last.totalSets} sets · {last.totalReps} reps
            </span>
          </div>
        </div>
      ) : (
        <div className="empty">Nothing logged yet. Build a session and the numbers start here.</div>
      )}

      <p className="footer-note">
        Udan is a training assistant, not medical advice. If something hurts, stop.
      </p>
    </div>
  );
}
