import { NextResponse } from "next/server";
import { dbConfigured, query, readDeviceToken, tokenHash } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/history
 * The last 20 finished sessions for the user behind this browser's token,
 * newest first, each with a small per-exercise summary.
 *
 * There is no username in this route and none in the response: the token picks
 * the user, so one person cannot ask for another person's history by naming
 * them. `configured: false` means there is no database on this deploy and the
 * app should read its local copy instead.
 */

interface SessionRow {
  id: string;
  day: string;
  focus: string;
  sets: number;
  reps: number;
  points: number;
  level: string;
  finished_at: string;
}

interface SetRow {
  session_id: string;
  exercise: string;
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

  const hash = tokenHash(token);

  try {
    const users = await query<{ username: string }>(
      "select username from users where token_hash = $1",
      [hash],
    );
    if (!users[0]) {
      return NextResponse.json({ configured: true, sessions: [], user: null });
    }

    const sessions = await query<SessionRow>(
      `select id, day::text as day, focus, sets, reps, points, level, finished_at
         from sessions
        where username = $1
        order by finished_at desc
        limit 20`,
      [users[0].username],
    );

    let summaries: SetRow[] = [];
    if (sessions.length > 0) {
      summaries = await query<SetRow>(
        `select session_id, exercise, count(*)::text as sets, coalesce(sum(reps),0)::text as reps
           from sets
          where session_id = any($1::text[])
          group by session_id, exercise
          order by session_id, min(id)`,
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
      user: { displayName: users[0].username },
      sessions: sessions.map((s) => ({
        id: s.id,
        startedAt: s.finished_at,
        finishedAt: s.finished_at,
        day: s.day,
        focus: s.focus,
        points: s.points,
        level: s.level,
        language: "",
        totalSets: s.sets,
        totalReps: s.reps,
        durationSeconds: 0,
        exercises: (bySession.get(s.id) ?? []).map((row) => ({
          exerciseKey: row.exercise,
          sets: Number(row.sets) || 0,
          reps: Number(row.reps) || 0,
        })),
      })),
    });
  } catch (err) {
    console.error("GET /api/history failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Could not read history from the database.", detail: "db_error", status: 500 },
      { status: 500 },
    );
  }
}
