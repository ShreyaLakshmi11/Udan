import { NextResponse } from "next/server";
import { dbConfigured, query, readDeviceToken, tokenHash } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/leaderboard
 * The week's board for this deployment: username, points, sessions. Nothing
 * else. No tokens, no session details, no timestamps, no email.
 *
 * The caller's own row is marked so the screen can highlight it, and it is
 * found from the browser's token rather than from a name in the URL, so this
 * route cannot be used to look anyone up.
 */

interface Row {
  username: string;
  points: number;
  sessions: number;
}

const LIMIT = 20;

export async function GET(req: Request) {
  if (!dbConfigured()) {
    return NextResponse.json({ configured: false, week: "this week", entries: [], me: null, total: 0 });
  }

  try {
    const rows = await query<Row>(
      `select username,
              coalesce(sum(points),0)::int as points,
              count(*)::int as sessions
         from sessions
        where finished_at >= date_trunc('week', now())
        group by username
        order by points desc, sessions desc, username asc
        limit ${LIMIT}`,
    );

    const counts = await query<{ total: string }>(
      `select count(distinct username)::text as total
         from sessions
        where finished_at >= date_trunc('week', now())`,
    );

    // Who is asking, from the token alone.
    let me: { username: string; rank: number; points: number; sessions: number } | null = null;
    const token = readDeviceToken(req);
    if (token) {
      const mine = await query<{ username: string; points: number; sessions: number }>(
        `select s.username,
                coalesce(sum(s.points),0)::int as points,
                count(*)::int as sessions
           from sessions s
           join users u on u.username = s.username
          where u.token_hash = $1 and s.finished_at >= date_trunc('week', now())
          group by s.username`,
        [tokenHash(token)],
      );
      const row = mine[0];
      if (row) {
        const ahead = await query<{ ahead: string }>(
          `select count(*)::text as ahead from (
             select username, coalesce(sum(points),0) as points
               from sessions
              where finished_at >= date_trunc('week', now())
              group by username
           ) t where t.points > $1`,
          [row.points],
        );
        me = { username: row.username, points: row.points, sessions: row.sessions, rank: Number(ahead[0]?.ahead ?? 0) + 1 };
      }
    }

    return NextResponse.json({
      configured: true,
      week: "this week",
      entries: rows.map((r, i) => ({ rank: i + 1, username: r.username, points: r.points, sessions: r.sessions })),
      me,
      total: Number(counts[0]?.total ?? rows.length),
    });
  } catch (err) {
    console.error("GET /api/leaderboard failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Could not read the leaderboard.", detail: "db_error", status: 500 },
      { status: 500 },
    );
  }
}
