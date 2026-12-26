import { NextResponse } from "next/server";
import { dbConfigured, readDeviceToken, userIdFromToken, withTransaction } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * POST /api/session
 * Saves one finished workout and its sets for this device.
 *
 * This route never talks to Sarvam, so it does not touch the daily voice cap.
 * If no database is configured it answers `{ saved: false, configured: false }`
 * and the app keeps using the browser copy without showing anything alarming.
 */

interface IncomingSet {
  exerciseKey?: unknown;
  setIndex?: unknown;
  reps?: unknown;
  completedAt?: unknown;
  formFlags?: unknown;
}

interface IncomingSession {
  id?: unknown;
  startedAt?: unknown;
  finishedAt?: unknown;
  focus?: unknown;
  language?: unknown;
  totalSets?: unknown;
  totalReps?: unknown;
  durationSeconds?: unknown;
  sets?: unknown;
}

const ID_RE = /^[A-Za-z0-9_-]{8,80}$/;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function count(value: unknown, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.round(n), max);
}

function isoDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = Date.parse(value);
  if (Number.isNaN(t)) return null;
  return new Date(t).toISOString();
}

export async function POST(req: Request) {
  let body: { device?: unknown; displayName?: unknown; session?: IncomingSession } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Could not read the session", detail: "bad_json", status: 400 },
      { status: 400 },
    );
  }

  if (!dbConfigured()) {
    return NextResponse.json({ saved: false, configured: false });
  }

  const token = readDeviceToken(req, body);
  if (!token) {
    return NextResponse.json(
      { error: "This device has no history token yet. Reload the page.", detail: "no_device", status: 400 },
      { status: 400 },
    );
  }

  const s = body.session ?? {};
  const id = text(s.id, 80);
  const startedAt = isoDate(s.startedAt);
  const finishedAt = isoDate(s.finishedAt);
  if (!ID_RE.test(id) || !startedAt || !finishedAt) {
    return NextResponse.json(
      { error: "That session is missing its id or times", detail: "bad_session", status: 400 },
      { status: 400 },
    );
  }

  const displayName = text(body.displayName, 60) || null;
  const focus = text(s.focus, 160) || "Workout";
  const language = text(s.language, 16) || "ta-IN";
  const totalSets = count(s.totalSets, 500);
  const totalReps = count(s.totalReps, 100000);
  const durationSeconds = count(s.durationSeconds, 60 * 60 * 12);

  const rows = Array.isArray(s.sets) ? (s.sets as IncomingSet[]).slice(0, 500) : [];
  const sets = rows
    .map((row, i) => ({
      exerciseKey: text(row.exerciseKey, 80) || "unknown",
      setIndex: count(row.setIndex ?? i + 1, 1000),
      reps: count(row.reps, 10000),
      completedAt: isoDate(row.completedAt),
      formFlags: Array.isArray(row.formFlags)
        ? row.formFlags.filter((f): f is string => typeof f === "string").slice(0, 12).map((f) => f.slice(0, 40))
        : [],
    }))
    .filter((row) => row.reps > 0);

  const userId = userIdFromToken(token);

  try {
    const result = await withTransaction(async (client) => {
      await client.query(
        `insert into users (id, display_name) values ($1, $2)
         on conflict (id) do update set display_name = coalesce(excluded.display_name, users.display_name)`,
        [userId, displayName],
      );

      const inserted = await client.query(
        `insert into sessions (id, user_id, started_at, finished_at, focus, language, total_sets, total_reps, duration_seconds)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         on conflict (id) do nothing
         returning id`,
        [id, userId, startedAt, finishedAt, focus, language, totalSets, totalReps, durationSeconds],
      );

      if (inserted.rowCount === 0) {
        return { duplicate: true, saved: sets.length };
      }

      for (const row of sets) {
        await client.query(
          `insert into sets (session_id, exercise_key, set_index, reps, completed_at, form_flags)
           values ($1,$2,$3,$4,$5,$6)`,
          [id, row.exerciseKey, row.setIndex, row.reps, row.completedAt, row.formFlags],
        );
      }
      return { duplicate: false, saved: sets.length };
    });

    return NextResponse.json({
      saved: true,
      configured: true,
      duplicate: result.duplicate,
      sessionId: id,
      sets: result.saved,
    });
  } catch (err) {
    console.error("POST /api/session failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        error: "Could not save the session to the database. It is still saved in this browser.",
        detail: "db_error",
        status: 500,
      },
      { status: 500 },
    );
  }
}
