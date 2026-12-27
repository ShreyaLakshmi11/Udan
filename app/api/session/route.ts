import { NextResponse } from "next/server";
import { dbConfigured, readDeviceToken, tokenHash, usernameKey, withTransaction } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * POST /api/session
 * Saves one finished workout, the day it belongs to, and its sets.
 *
 * The trigger is the same one that marks the day done on the phone: a session
 * that was actually run to the end. Nothing is written when a session is only
 * started. If no database is configured the route answers
 * `{ saved: false, configured: false }` and the app keeps the browser copy
 * without pretending the server has it.
 */

interface IncomingSet {
  exercise?: unknown;
  dose?: unknown;
  unit?: unknown;
  reps?: unknown;
  doneAt?: unknown;
}

interface IncomingSession {
  id?: unknown;
  day?: unknown;
  focus?: unknown;
  sets?: unknown;
  reps?: unknown;
  points?: unknown;
  level?: unknown;
  finishedAt?: unknown;
  setsDetail?: unknown;
  detail?: unknown;
}

const ID_RE = /^[A-Za-z0-9_-]{8,80}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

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
  let body: { device?: unknown; username?: unknown; session?: IncomingSession } = {};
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

  const username = usernameKey(body.username);
  if (!username) {
    return NextResponse.json(
      { error: "A session needs a username to belong to.", detail: "no_username", status: 400 },
      { status: 400 },
    );
  }

  const s = body.session ?? {};
  const id = text(s.id, 80);
  const finishedAt = isoDate(s.finishedAt);
  const day = DAY_RE.test(text(s.day, 10)) ? text(s.day, 10) : finishedAt ? finishedAt.slice(0, 10) : null;
  if (!ID_RE.test(id) || !finishedAt || !day) {
    return NextResponse.json(
      { error: "That session is missing its id, day or finish time", detail: "bad_session", status: 400 },
      { status: 400 },
    );
  }

  const focus = text(s.focus, 160) || "Workout";
  const totalSets = count(s.sets, 500);
  const totalReps = count(s.reps, 100000);
  const points = count(s.points, 100000);
  const level = text(s.level, 16) || "beginner";

  const rawRows = Array.isArray(s.setsDetail) ? (s.setsDetail as IncomingSet[]) : Array.isArray(s.detail) ? (s.detail as IncomingSet[]) : [];
  const rows = rawRows.slice(0, 500).map((row) => ({
    exercise: text(row.exercise, 80) || "unknown",
    dose: text(row.dose, 24),
    unit: text(row.unit, 8) === "sec" ? "sec" : "reps",
    reps: count(row.reps, 10000),
    doneAt: isoDate(row.doneAt),
  }));

  const hash = tokenHash(token);

  try {
    const result = await withTransaction(async (client) => {
      // The token finds the user. A known token keeps its row; a new token with
      // a name that already exists takes that row over, because the name is the
      // account in this app.
      const found = await client.query<{ username: string }>(
        "select username from users where token_hash = $1",
        [hash],
      );
      let owner = found.rows[0]?.username ?? null;
      if (!owner) {
        const taken = await client.query<{ username: string }>(
          "select username from users where username = $1",
          [username],
        );
        if (taken.rows[0]) {
          owner = taken.rows[0].username;
          await client.query("update users set token_hash = $1, last_seen = now() where username = $2", [hash, owner]);
        } else {
          await client.query("insert into users (username, token_hash) values ($1, $2)", [username, hash]);
          owner = username;
        }
      } else {
        await client.query("update users set last_seen = now() where username = $1", [owner]);
      }

      const inserted = await client.query(
        `insert into sessions (id, username, day, focus, sets, reps, points, level, finished_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         on conflict (id) do nothing
         returning id`,
        [id, owner, day, focus, totalSets, totalReps, points, level, finishedAt],
      );

      if (inserted.rowCount === 0) return { duplicate: true, saved: 0, username: owner };

      for (const row of rows) {
        await client.query(
          "insert into sets (session_id, exercise, dose, unit, reps, done_at) values ($1,$2,$3,$4,$5,$6)",
          [id, row.exercise, row.dose, row.unit, row.reps, row.doneAt],
        );
      }
      return { duplicate: false, saved: rows.length, username: owner };
    });

    return NextResponse.json({
      saved: true,
      configured: true,
      duplicate: result.duplicate,
      sessionId: id,
      sets: result.saved,
      username: result.username,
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
