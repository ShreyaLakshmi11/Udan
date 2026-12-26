"use client";

import LangPicker from "./LangPicker";
import VoiceLoop from "./VoiceLoop";
import Ring from "./Ring";
import StreakFlame from "./StreakFlame";
import Kinetic from "./Kinetic";
import Marquee from "./Marquee";
import VoiceInput from "./VoiceInput";
import type { Lang } from "@/lib/lang";
import type { HistoryEntry } from "@/lib/types";
import type { GameStats } from "@/lib/gamify";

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
  langAuto,
  setLangAuto,
  stats,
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
  langAuto: boolean;
  setLangAuto: (auto: boolean) => void;
  stats: GameStats;
  onHistory: () => void;
}) {
  const last = history[history.length - 1];

  return (
    <div>
      <div className="hero">
        <h1 className="hero-title">
          <span className="hero-line-1">Say your workout.</span>
          <br />
          <span className="hero-line-2">
            Udan <span className="hero-accent">builds it.</span>
          </span>
        </h1>
        <VoiceLoop />
        <p className="hero-line">Hands-free. In your language.</p>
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

      {stats.sessions > 0 && (
        <Marquee
          items={[
            `${stats.points} points`,
            `${stats.streak}-day streak`,
            `level ${stats.level} ${stats.levelName}`,
            `${stats.sessions} sessions`,
            `${stats.sets} sets`,
          ]}
        />
      )}

      {stats.sessions > 0 && (
        <button type="button" className="score-strip" onClick={onHistory}>
          <span className="score-main">
            <strong>{stats.points}</strong> points
          </span>
          <span className="score-dot">·</span>
          <span className={`score-streak${stats.streak > 1 ? " hot" : ""}`}>
            <StreakFlame streak={stats.streak} />
            {stats.streak >= 1 ? `${stats.streak}-day streak` : "no streak yet"}
          </span>
          <span className="score-dot">·</span>
          <span className="score-level">
            <Ring
              value={stats.levelSpan > 0 ? stats.intoLevel / stats.levelSpan : 1}
              size={26}
              stroke={3}
            >
              <span className="score-ring-num">{stats.level}</span>
            </Ring>
            <span>{stats.levelName}</span>
          </span>
        </button>
      )}

      <LangPicker value={lang} onChange={setLang} langAuto={langAuto} setLangAuto={setLangAuto} compact />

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
        <div className="hist-link-row">
          <button type="button" className="link-btn" onClick={onHistory}>
            See your history
          </button>
        </div>
      )}

      {building && (
        <div className="skeleton-card" aria-hidden="true">
          <span />
          <span />
          <span />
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
