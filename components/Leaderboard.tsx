"use client";

import { useEffect, useState } from "react";
import { deviceToken } from "@/lib/device";

/**
 * The week's board. Everyone using this app on this deployment, by the points
 * they have earned this week. Usernames and numbers only: no session details,
 * no timestamps, nothing that is not already on her own Progress screen.
 */

interface Entry {
  rank: number;
  username: string;
  points: number;
  sessions: number;
}

interface Board {
  configured: boolean;
  week: string;
  entries: Entry[];
  me: { username: string; rank: number; points: number; sessions: number } | null;
  total: number;
}

export default function Leaderboard() {
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const token = deviceToken();
    fetch("/api/leaderboard", {
      headers: token ? { "x-udan-device": token } : undefined,
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("no board");
        return (await res.json()) as Board;
      })
      .then((data) => {
        if (alive) setBoard(data);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (failed) return null;

  return (
    <>
      <div className="section-head">
        <span className="section-title">This week</span>
        <span className="section-link">
          {board?.configured && board.total > 0 ? `${board.total} training` : "leaderboard"}
        </span>
      </div>

      <div className="card">
        {!board && (
          <p className="body-note" style={{ margin: 0 }}>
            Reading the board…
          </p>
        )}

        {board && !board.configured && (
          <p className="body-note" style={{ margin: 0 }}>
            The board fills in when the shared database is on. Until then this phone keeps your own
            history.
          </p>
        )}

        {board && board.configured && board.entries.length === 0 && (
          <p className="body-note" style={{ margin: 0 }}>
            Nobody has finished a session this week yet. The first one takes the top.
          </p>
        )}

        {board && board.configured && board.entries.length > 0 && (
          <>
            {board.entries.map((e) => {
              const mine = board.me?.username === e.username;
              return (
                <div className={`board-row${mine ? " me" : ""}`} key={e.username}>
                  <span className="board-rank">{e.rank}</span>
                  <span className="board-name">{e.username}</span>
                  <span className="board-points">
                    {e.points} pts
                    <em>{e.sessions} {e.sessions === 1 ? "session" : "sessions"}</em>
                  </span>
                </div>
              );
            })}

            {board.me && !board.entries.some((e) => e.username === board.me?.username) && (
              <div className="board-row me">
                <span className="board-rank">{board.me.rank}</span>
                <span className="board-name">{board.me.username}</span>
                <span className="board-points">
                  {board.me.points} pts
                  <em>
                    {board.me.sessions} {board.me.sessions === 1 ? "session" : "sessions"}
                  </em>
                </span>
              </div>
            )}

            <p className="body-note">
              Everyone training on this app this week, by points. Usernames only.
            </p>
          </>
        )}
      </div>
    </>
  );
}
