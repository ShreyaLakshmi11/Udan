"use client";

import { useState } from "react";

/**
 * The owner view. One passcode box, nothing else until it is right: the page
 * holds no data in its source, asks the server only with the passcode in the
 * body, and keeps it in this tab's sessionStorage so a reload does not lose it.
 */

interface AdminUser {
  username: string;
  firstSeen: string;
  lastSeen: string;
  sessionCount: number;
  sets: number;
  reps: number;
  points: number;
}

interface AdminSession {
  id: string;
  username: string;
  day: string;
  focus: string;
  sets: number;
  reps: number;
  points: number;
  level: string;
  finishedAt: string;
}

function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export default function AdminPage() {
  const [passcode, setPasscode] = useState("");
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [sessions, setSessions] = useState<AdminSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as {
        users?: AdminUser[];
        sessions?: AdminSession[];
        error?: string;
        configured?: boolean;
      };
      if (!res.ok) {
        setUsers(null);
        setError(data.error || "That did not work.");
        return;
      }
      if (data.configured === false) {
        setUsers(null);
        setError("No DATABASE_URL is set on this deploy, so there is nothing stored yet.");
        return;
      }
      setUsers(data.users ?? []);
      setSessions(data.sessions ?? []);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app" style={{ paddingTop: 28, paddingBottom: 40 }}>
      <h1 className="screen-title" style={{ marginBottom: 16 }}>Udan owner</h1>

      <form onSubmit={unlock}>
        <div className="card">
          <span className="field-label">Passcode</span>
          <input
            className="input"
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            aria-label="Admin passcode"
            autoComplete="current-password"
          />
          <button type="submit" className="btn btn-primary" style={{ marginTop: 10 }} disabled={busy}>
            {busy ? "Checking" : "Open"}
          </button>
        </div>
      </form>

      {error && <div className="banner error">{error}</div>}

      {users && (
        <>
          <div className="section-head">
            <span className="section-title">People</span>
            <span className="section-link">{users.length}</span>
          </div>
          <div className="card">
            {users.length === 0 && <div className="empty" style={{ padding: 14 }}>Nobody yet.</div>}
            {users.map((u) => (
              <div className="row" key={u.username}>
                <span>{u.username}</span>
                <span className="row-value">
                  {u.sessionCount} sessions · {u.sets} sets · {u.points} pts · seen {when(u.lastSeen)}
                </span>
              </div>
            ))}
          </div>

          <div className="section-head">
            <span className="section-title">Recent sessions</span>
            <span className="section-link">last {sessions.length}</span>
          </div>
          <div className="card">
            {sessions.length === 0 && <div className="empty" style={{ padding: 14 }}>No sessions yet.</div>}
            {sessions.map((s) => (
              <div className="row" key={s.id}>
                <span>
                  {s.username} · {s.focus}
                </span>
                <span className="row-value">
                  {s.day} · {s.sets} sets · {s.reps} reps · {s.level}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
