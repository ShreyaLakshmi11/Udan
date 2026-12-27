"use client";

import { deviceToken, displayName } from "./device";
import { pointsForSession } from "./gamify";
import { todayKey } from "./today";
import type { SessionState } from "./types";

/**
 * The browser side of history storage.
 *
 * Every call is best-effort: if there is no database, or the network is out, the
 * app keeps working from localStorage and the screen says nothing scary.
 */

export interface RemoteExercise {
  exerciseKey: string;
  sets: number;
  reps: number;
}

export interface RemoteSession {
  id: string;
  startedAt: string;
  finishedAt: string;
  focus: string;
  language: string;
  totalSets: number;
  totalReps: number;
  durationSeconds: number;
  exercises: RemoteExercise[];
}

export interface RemoteSet {
  exerciseKey: string;
  setIndex: number;
  reps: number;
  completedAt: string | null;
  formFlags: string[];
}

export interface RemoteSessionDetail extends Omit<RemoteSession, "exercises"> {
  sets: RemoteSet[];
}

export interface HistoryResult {
  configured: boolean;
  sessions: RemoteSession[];
  user: { displayName: string | null } | null;
}

function headers(): HeadersInit {
  const token = deviceToken();
  return { "Content-Type": "application/json", ...(token ? { "x-udan-device": token } : {}) };
}

export function newSessionId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID().replace(/-/g, "");
    }
  } catch {
    /* fall through */
  }
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** What POST /api/session expects, built from the session the coach just ended. */
export function sessionPayload(state: SessionState, id: string, lang: string) {
  void lang;
  const finished = Date.now();
  const finishedAt = new Date(finished).toISOString();
  const level = state.difficulty ?? "beginner";
  const setsDone = state.log.length;
  return {
    device: deviceToken(),
    username: displayName(),
    session: {
      id,
      day: todayKey(new Date(finished)),
      focus: state.plan.title_en || state.plan.focus_en,
      sets: setsDone,
      reps: state.log.reduce((n, l) => n + l.reps, 0),
      points: pointsForSession(setsDone, level),
      level,
      finishedAt,
      setsDetail: state.log.map((l) => {
        const block = state.plan.blocks[l.block];
        return {
          exercise: block?.exerciseId || "unknown",
          dose: block?.reps ?? "",
          unit: block?.unit === "sec" ? "sec" : "reps",
          reps: l.reps,
          doneAt: l.at,
        };
      }),
    },
  };
}

/** The last save this tab started, so the history screen never reads before it lands. */
let pendingSave: Promise<unknown> | null = null;

export async function saveSessionRemote(
  state: SessionState,
  id: string,
  lang: string,
): Promise<{ saved: boolean; configured: boolean }> {
  const run = (async (): Promise<{ saved: boolean; configured: boolean }> => {
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(sessionPayload(state, id, lang)),
      });
      if (!res.ok) return { saved: false, configured: true };
      const data = (await res.json()) as { saved?: boolean; configured?: boolean };
      return { saved: Boolean(data.saved), configured: Boolean(data.configured) };
    } catch {
      return { saved: false, configured: true };
    }
  })();

  pendingSave = run;
  try {
    return await run;
  } finally {
    if (pendingSave === run) pendingSave = null;
  }
}

export async function loadRemoteHistory(): Promise<HistoryResult> {
  if (pendingSave) await pendingSave.catch(() => undefined);
  try {
    const res = await fetch("/api/history", { headers: headers(), cache: "no-store" });
    if (!res.ok) return { configured: true, sessions: [], user: null };
    const data = (await res.json()) as Partial<HistoryResult>;
    return {
      configured: Boolean(data.configured),
      sessions: Array.isArray(data.sessions) ? data.sessions : [],
      user: data.user ?? null,
    };
  } catch {
    return { configured: true, sessions: [], user: null };
  }
}

export async function loadRemoteSession(id: string): Promise<RemoteSessionDetail | null> {
  try {
    const res = await fetch(`/api/history/${encodeURIComponent(id)}`, { headers: headers(), cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { session?: RemoteSessionDetail };
    return data.session ?? null;
  } catch {
    return null;
  }
}
