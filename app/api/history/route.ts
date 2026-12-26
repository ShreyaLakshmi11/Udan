import { NextResponse } from "next/server";
import { dbConfigured, query, readDeviceToken, userIdFromToken } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/history
 * The last 20 workouts this device saved, newest first, with a small exercise
 * summary on each one. `configured: false` means there is no database and the
 * app should show its local copy instead.
 */

interface SessionRow {
  id: string;
  started_at: string;
  finished_at: string;
  focus: string;
  language: string;
  total_sets: number;
  total_reps: number;
  duration_seconds: number;
}

interface SetRow {
  session_id: string;
  exercise_key: string;
  sets: string;
  reps: string;
}

export async function GET(req: Request) {
  if (!dbConfigured()) {
    return NextResponse.json({ configured: false, sessions: [], user: null });
  }

  const token = readDeviceToken(req);
  if (!token) {
    return NextResponse.json(
      { error: "This device has no history token yet. Reload the page.", detail: "no_device", status: 400 },
      { status: 400 },
    );
  }

  const userId = userIdFromToken(token);

  try {
    const users = await query<{ display_name: string | null; created_at: string }>(
      "select display_name, created_at from users where id = $1",
      [userId],
    );

    const sessions = await query<SessionRow>(
      `select id, started_at, finished_at, focus, language, total_sets, total_reps, duration_seconds
         from sessions
        where user_id = $1
        order by finished_at desc
        limit 20`,
      [userId],
    );

    let summaries: SetRow[] = [];
    if (sessions.length > 0) {
      summaries = await query<SetRow>(
        `select session_id, exercise_key, count(*)::text as sets, coalesce(sum(reps),0)::text as reps
           from sets
          where session_id = any($1::text[])
          group by session_id, exercise_key
          order by session_id, min(set_index)`,
        [sessions.map((s) => s.id)],
      );
    }

    const bySession = new Map<string, SetRow[]>();
    for (const row of summaries) {
      const list = bySession.get(row.session_id) ?? [];
      list.push(row);
      bySession.set(row.session_id, list);
    }

    return NextResponse.json({
      configured: true,
      user: users[0] ? { displayName: users[0].display_name, createdAt: users[0].created_at } : null,
      sessions: sessions.map((s) => ({
        id: s.id,
        startedAt: s.started_at,
        finishedAt: s.finished_at,
        focus: s.focus,
        language: s.language,
        totalSets: s.total_sets,
        totalReps: s.total_reps,
        durationSeconds: s.duration_seconds,
        exercises: (bySession.get(s.id) ?? []).map((r) => ({
          exerciseKey: r.exercise_key,
          sets: Number(r.sets),
          reps: Number(r.reps),
        })),
      })),
    });
  } catch (err) {
    console.error("GET /api/history failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        error: "Could not read the history from the database.",
        detail: "db_error",
        status: 500,
      },
      { status: 500 },
    );
  }
}
