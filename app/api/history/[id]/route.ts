import { NextResponse } from "next/server";
import { dbConfigured, query, readDeviceToken, userIdFromToken } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/history/[id]
 * One saved workout with every set in order. Only the device that owns it can
 * read it: the query is filtered by the hashed device token, so a guessed id
 * from another device comes back empty.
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
  exercise_key: string;
  set_index: number;
  reps: number;
  completed_at: string | null;
  form_flags: string[] | null;
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!dbConfigured()) {
    return NextResponse.json(
      { error: "History storage is not configured on this deploy.", detail: "no_database", status: 503 },
      { status: 503 },
    );
  }

  const token = readDeviceToken(req);
  if (!token) {
    return NextResponse.json(
      { error: "This device has no history token yet. Reload the page.", detail: "no_device", status: 400 },
      { status: 400 },
    );
  }

  const { id } = await ctx.params;
  if (!id || id.length > 80) {
    return NextResponse.json(
      { error: "That session id is not valid", detail: "bad_id", status: 400 },
      { status: 400 },
    );
  }

  try {
    const rows = await query<SessionRow>(
      `select id, started_at, finished_at, focus, language, total_sets, total_reps, duration_seconds
         from sessions
        where id = $1 and user_id = $2`,
      [id, userIdFromToken(token)],
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No session with that id on this device", detail: "not_found", status: 404 },
        { status: 404 },
      );
    }

    const sets = await query<SetRow>(
      `select exercise_key, set_index, reps, completed_at, form_flags
         from sets
        where session_id = $1
        order by set_index asc, id asc`,
      [id],
    );

    const s = rows[0];
    return NextResponse.json({
      configured: true,
      session: {
        id: s.id,
        startedAt: s.started_at,
        finishedAt: s.finished_at,
        focus: s.focus,
        language: s.language,
        totalSets: s.total_sets,
        totalReps: s.total_reps,
        durationSeconds: s.duration_seconds,
        sets: sets.map((row) => ({
          exerciseKey: row.exercise_key,
          setIndex: row.set_index,
          reps: row.reps,
          completedAt: row.completed_at,
          formFlags: row.form_flags ?? [],
        })),
      },
    });
  } catch (err) {
    console.error("GET /api/history/[id] failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Could not read that session from the database.", detail: "db_error", status: 500 },
      { status: 500 },
    );
  }
}
