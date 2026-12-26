"use client";

import LangPicker from "./LangPicker";
import VoiceInput from "./VoiceInput";
import type { Lang } from "@/lib/lang";
import type { HistoryEntry } from "@/lib/types";

const QUICK_GOALS = [
  "Leg day, 40 min",
  "Chest & shoulders, gym",
  "Back & arms, 30 min",
  "At home, no equipment",
  "Full body, 25 min",
];

export default function SetupScreen({
  goal,
  setGoal,
  onBuild,
  building,
  keyConfigured,
  history,
  error,
  onError,
  lang,
  setLang,
  onHistory,
}: {
  goal: string;
  setGoal: (v: string) => void;
  onBuild: () => void;
  building: boolean;
  keyConfigured: boolean;
  history: HistoryEntry[];
  error: string | null;
  onError: (m: string) => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  onHistory: () => void;
}) {
  const last = history[history.length - 1];

  return (
    <div>
      <div className="hero">
        <h1 className="hero-title">
          Say your workout.
          <br />
          Udan <span>builds it</span>.
        </h1>
        <p className="hero-sub">
          A voice coach for the gym, in your language. State your goal and it builds the session, calls
          every set and rest out loud, and logs your reps by voice. Your hands never leave the bar.
        </p>
      </div>

      {!keyConfigured && (
        <div className="banner">
          <div>
            <strong>Sarvam key missing.</strong> Add <code>SARVAM_API_KEY</code> to <code>.env.local</code> for
            local, or to your Vercel environment variables for the deploy. Voice needs it. Until then the plan
            still builds and the buttons still work.
          </div>
        </div>
      )}

      {error && <div className="banner error">{error}</div>}

      <LangPicker value={lang} onChange={setLang} />

      <div className="card">
        <label className="field-label" htmlFor="goal">
          What are you training today?
        </label>
        <textarea
          id="goal"
          className="goal-input"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="e.g. Leg day, 40 minutes, dumbbells only"
          rows={3}
        />

        <div className="chips">
          {QUICK_GOALS.map((q) => (
            <button key={q} type="button" className="chip" onClick={() => setGoal(q)}>
              {q}
            </button>
          ))}
        </div>

        <div className="voice-row">
          <VoiceInput onText={(t) => setGoal(t)} onError={onError} disabled={building} title="Speak your goal" />
          <div className="hint">Tap the mic and speak. It builds the plan from your own words.</div>
        </div>
      </div>

      {last && (
        <div className="history-note">
          <span>Last time: {last.title_en}</span>
          <span style={{ opacity: 0.6 }}>·</span>
          <span>
            {last.totalSets} sets, {last.totalReps} reps
          </span>
          <span style={{ opacity: 0.6 }}>·</span>
          <button type="button" className="link-btn" onClick={onHistory}>
            History
          </button>
        </div>
      )}

      {!last && (
        <div className="history-note">
          <button type="button" className="link-btn" onClick={onHistory}>
            See your history
          </button>
        </div>
      )}

      <div className="spacer" style={{ minHeight: 18 }} />

      <button type="button" className="btn btn-primary" onClick={onBuild} disabled={building}>
        {building ? "Building your session…" : "Build my session"}
      </button>

      <p className="footer-note">
        Udan is a training assistant, not medical advice. If something hurts, stop.
      </p>
    </div>
  );
}
