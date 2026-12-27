import { NextResponse } from "next/server";
import { dbConfigured, query, readDeviceToken, tokenHash } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/history/[id]
 * One saved workout with every set in order.
 *
 * The token owns it: the session row is joined to the token's user, so a
 * guessed id from another browser comes back empty rather than leaking it.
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
  exercise: string;
  dose: string;
  unit: string;
  reps: number;
  done_at: string | null;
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
      `select s.id, s.day::text as day, s.focus, s.sets, s.reps, s.points, s.level, s.finished_at
         from sessions s
         join users u on u.username = s.username
        where s.id = $1 and u.token_hash = $2`,
      [id, tokenHash(token)],
    );
    if (!rows[0]) {
      return NextResponse.json({ error: "That session is not here.", detail: "not_found", status: 404 }, { status: 404 });
    }

    const sets = await query<SetRow>(
      `select exercise, dose, unit, reps, done_at
         from sets
        where session_id = $1
        order by id`,
      [id],
    );

    const one = rows[0];
    return NextResponse.json({
      session: {
        id: one.id,
        startedAt: one.finished_at,
        finishedAt: one.finished_at,
        day: one.day,
        focus: one.focus,
        points: one.points,
        level: one.level,
        language: "",
        totalSets: one.sets,
        totalReps: one.reps,
        durationSeconds: 0,
        exercises: [],
        sets: sets.map((s, i) => ({
          exerciseKey: s.exercise,
          setIndex: i + 1,
          dose: s.dose,
          unit: s.unit,
          reps: s.reps,
          completedAt: s.done_at,
          formFlags: [],
        })),
      },
    });
  } catch (err) {
    console.error("GET /api/history/[id] failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Could not read that session.", detail: "db_error", status: 500 },
      { status: 500 },
    );
  }
}
