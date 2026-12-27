"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import VoiceRow from "./VoiceRow";
import { dietGreeting } from "@/lib/tabVoice";
import type { DietDay, TrainingType } from "@/lib/diet";

/**
 * A day of eating that follows the training.
 *
 * Honest by design: ranges, not invented precision; one plain line saying this
 * is general guidance and not medical advice; and if the model is slow or down
 * the server hands back a locally built day, so the screen is never empty.
 */
export default function DietTab({
  name,
  type,
  typeLabel,
  difficulty,
  prefs,
  weightKg,
  onAddPref,
  onEditWeight,
  onVoice,
  onVoiceError,
}: {
  name: string;
  type: TrainingType;
  typeLabel: string;
  difficulty: string;
  prefs: string[];
  /** Her weight from the profile step, or null if she skipped it. */
  weightKg: number | null;
  onAddPref: (pref: string) => void;
  onEditWeight: () => void;
  onVoice: (text: string) => Promise<string | null> | string | null;
  onVoiceError: (message: string) => void;
}) {
  const [day, setDay] = useState<DietDay | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const key = useMemo(
    () => `${type}|${difficulty}|${weightKg ?? "nw"}|${prefs.join(",")}`,
    [type, difficulty, prefs, weightKg],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/diet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, difficulty, prefs, weightKg }),
      });
      const data = (await res.json()) as { day?: DietDay; error?: string };
      if (!res.ok || !data.day) throw new Error(data.error || "Could not build the day");
      setDay(data.day);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not build the day.");
    } finally {
      setLoading(false);
    }
  }, [difficulty, prefs, type, weightKg]);

  useEffect(() => {
    void load();
    // key covers type, level and preferences together
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div>
      <h1 className="screen-title">Diet</h1>
      <p className="screen-sub">
        {name ? `${name}, ` : ""}
        eating for {typeLabel.toLowerCase()}.
      </p>

      {error && <div className="banner error">{error}</div>}

      {loading && !day && (
        <div className="card">
          <div className="empty" style={{ padding: 16 }}>
            Building today&apos;s food around {typeLabel.toLowerCase()}…
          </div>
        </div>
      )}

      {day && (
        <>
          <div className="card">
            <div className="row" style={{ paddingTop: 0 }}>
              <span className="field-label" style={{ margin: 0 }}>
                {day.title}
              </span>
              <span className="row-value">
                {day.calories[0]}–{day.calories[1]} kcal
              </span>
            </div>
            <div className="row" style={{ borderBottom: 0, paddingBottom: 0 }}>
              <span className="field-label" style={{ margin: 0 }}>
                Protein
              </span>
              <span className="row-value">
                {day.protein[0]}–{day.protein[1]} g
              </span>
            </div>
            <p className="hint" style={{ marginTop: 8 }}>
              {day.summary}
            </p>
            <p className="body-note">
              {day.basis === "weight" && day.weightKg !== null
                ? `Protein and calories worked out from your ${day.weightKg} kg. Your level only moves the carbs.`
                : "A rough range, because there is no weight to work from yet. Add yours and the numbers fit you."}{" "}
              {day.basis === "weight" ? null : (
                <button type="button" className="link-btn" onClick={onEditWeight}>
                  Add weight
                </button>
              )}
            </p>
          </div>

          <div className="section-head">
            <span className="section-title">The day</span>
            <span className="goal-note">{day.meals.length} meals</span>
          </div>

          <div className="card">
            {day.meals.map((m) => (
              <div className="meal" key={`${m.name}-${m.time}`}>
                <div className="meal-head">
                  <span className="meal-name">{m.name}</span>
                  <span className="meal-time">{m.time}</span>
                </div>
                <ul className="meal-items">
                  {m.items.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
                <span className="meal-protein">{m.protein} g protein</span>
              </div>
            ))}
          </div>

          {day.notes.length > 0 && (
            <div className="card">
              {day.notes.map((n) => (
                <p className="hint" key={n} style={{ margin: "4px 0" }}>
                  {n}
                </p>
              ))}
            </div>
          )}
        </>
      )}

      <div className="section-head">
        <span className="section-title">Your food</span>
        {prefs.length > 0 && <span className="goal-note">{prefs.length} set</span>}
      </div>
      <div className="card">
        {prefs.length === 0 ? (
          <p className="hint" style={{ margin: 0 }}>
            Say or tap what you eat: vegetarian, no eggs, no whey. It changes the day.
          </p>
        ) : (
          <div className="chips">
            {prefs.map((p) => (
              <span className="chip" key={p}>
                {p}
              </span>
            ))}
          </div>
        )}
        <div className="chips" style={{ marginTop: 10 }}>
          {["vegetarian", "no eggs", "no whey"].map((p) =>
            prefs.includes(p) ? null : (
              <button key={p} type="button" className="chip" onClick={() => onAddPref(p)}>
                {p}
              </button>
            ),
          )}
        </div>
      </div>

      <VoiceRow
        name={name}
        greeting={dietGreeting(name, typeLabel)}
        title="Ask about food"
        sub="What should I eat after this. I am vegetarian."
        onVoice={onVoice}
        onError={onVoiceError}
      />

      <p className="footer-note">
        General guidance, not medical or dietetic advice. Ranges are estimates for a healthy adult
        training at this level; a doctor or a dietitian knows your body and this app does not.
      </p>
    </div>
  );
}
