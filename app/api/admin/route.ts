import { NextResponse } from "next/server";
import { adminPasscode, dbConfigured, passcodeMatches, query } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/admin
 * The owner view: every user, when they were last seen, how many sessions they
 * finished, and their most recent ones.
 *
 * The passcode travels in the body, never in the URL, and is compared with the
 * ADMIN_PASSCODE environment variable in constant time. No passcode, no data:
 * without the env var the route answers 503 and nothing else, and a wrong
 * passcode gets 401 with no rows in the body.
 */

interface UserRow {
  username: string;
  first_seen: string;
  last_seen: string;
  session_count: string;
  sets: string;
  reps: string;
  points: string;
}

interface SessionRow {
  id: string;
  username: string;
  day: string;
  focus: string;
  sets: number;
  reps: number;
  points: number;
  level: string;
  finished_at: string;
}

export async function POST(req: Request) {
  if (!adminPasscode()) {
    return NextResponse.json(
      { error: "No ADMIN_PASSCODE is set on this deploy, so the owner view is off.", detail: "no_passcode", status: 503 },
      { status: 503 },
    );
  }

  let body: { passcode?: unknown } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send the passcode.", detail: "bad_json", status: 400 }, { status: 400 });
  }

  const given = typeof body.passcode === "string" ? body.passcode : null;
  if (!passcodeMatches(given)) {
    return NextResponse.json({ error: "That passcode is not right.", detail: "bad_passcode", status: 401 }, { status: 401 });
  }

  if (!dbConfigured()) {
    return NextResponse.json({ configured: false, users: [], sessions: [] });
  }

  try {
    const users = await query<UserRow>(
      `select u.username,
              u.first_seen,
              u.last_seen,
              count(s.id)::text as session_count,
              coalesce(sum(s.sets),0)::text as sets,
              coalesce(sum(s.reps),0)::text as reps,
              coalesce(sum(s.points),0)::text as points
         from users u
         left join sessions s on s.username = u.username
        group by u.username, u.first_seen, u.last_seen
        order by u.last_seen desc
        limit 200`,
    );

    const sessions = await query<SessionRow>(
      `select id, username, day::text as day, focus, sets, reps, points, level, finished_at
         from sessions
        order by finished_at desc
        limit 50`,
    );

    return NextResponse.json({
      configured: true,
      users: users.map((u) => ({
        username: u.username,
        firstSeen: u.first_seen,
        lastSeen: u.last_seen,
        sessionCount: Number(u.session_count) || 0,
        sets: Number(u.sets) || 0,
        reps: Number(u.reps) || 0,
        points: Number(u.points) || 0,
      })),
      sessions: sessions.map((s) => ({
        id: s.id,
        username: s.username,
        day: s.day,
        focus: s.focus,
        sets: s.sets,
        reps: s.reps,
        points: s.points,
        level: s.level,
        finishedAt: s.finished_at,
      })),
    });
  } catch (err) {
    console.error("POST /api/admin failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Could not read the database.", detail: "db_error", status: 500 },
      { status: 500 },
    );
  }
}
