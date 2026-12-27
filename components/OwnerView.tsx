"use client";

import { useCallback, useEffect, useState } from "react";
import { clearOwnerPasscode, ownerPasscode, saveOwnerPasscode } from "@/lib/owner";

/**
 * The owner view inside the app, for the one person who is both the owner and a
 * user. Same gate as /admin: one passcode, checked by the same /api/admin call,
 * nothing shown until the server says yes. The passcode lives in this tab's
 * sessionStorage and there is a control to forget it.
 */

interface OwnerUser {
  username: string;
  firstSeen: string;
  lastSeen: string;
  sessionCount: number;
  sets: number;
  reps: number;
  points: number;
}

interface OwnerSession {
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

function stamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export default function OwnerView({ onBack }: { onBack: () => void }) {
  const [passcode, setPasscode] = useState("");
  const [users, setUsers] = useState<OwnerUser[] | null>(null);
  const [sessions, setSessions] = useState<OwnerSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = useCallback(async (code: string, remember: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: code }),
      });
      const data = (await res.json()) as {
        users?: OwnerUser[];
        sessions?: OwnerSession[];
        error?: string;
        configured?: boolean;
      };
      if (!res.ok) {
        setUsers(null);
        setSessions([]);
        setError(data.error || "That did not work.");
        return;
      }
      // The server accepted it, so this tab remembers it. A database that is
      // not connected yet is not a wrong passcode.
      if (remember) saveOwnerPasscode(code);
      if (data.configured === false) {
        setUsers(null);
        setSessions([]);
        setError("No database is connected yet, so there is nothing stored.");
        return;
      }
      setUsers(data.users ?? []);
      setSessions(data.sessions ?? []);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }, []);

  // A reload in this tab keeps the view; a new tab starts locked.
  useEffect(() => {
    const saved = ownerPasscode();
    if (saved) {
      setPasscode(saved);
      void open(saved, false);
    }
  }, [open]);

  function leave() {
    clearOwnerPasscode();
    setPasscode("");
    setUsers(null);
    setSessions([]);
    setError(null);
  }

  const unlocked = users !== null;

  return (
    <div>
      <h1 className="screen-title">Owner view</h1>

      {!unlocked && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void open(passcode, true);
          }}
        >
          <div className="card">
            <span className="field-label">Passcode</span>
            <input
              className="input"
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              aria-label="Owner passcode"
              autoComplete="current-password"
            />
            <button type="submit" className="btn btn-primary" style={{ marginTop: 10 }} disabled={busy}>
              {busy ? "Checking" : "Open owner view"}
            </button>
          </div>
        </form>
      )}

      {error && <div className="banner error">{error}</div>}

      {unlocked && (
        <>
          <div className="section-head">
            <span className="section-title">People</span>
            <span className="section-link">{users.length}</span>
          </div>
          <div className="card">
            {users.length === 0 && (
              <div className="empty" style={{ padding: 14 }}>
                Nobody has finished a session yet.
              </div>
            )}
            {users.map((u) => (
              <div className="owner-item" key={u.username}>
                <div className="owner-name">{u.username}</div>
                <div className="owner-meta">
                  {u.sessionCount} sessions · {u.sets} sets · {u.points} pts
                </div>
                <div className="owner-meta">Last seen {stamp(u.lastSeen)}</div>
              </div>
            ))}
          </div>

          <div className="section-head">
            <span className="section-title">Recent sessions</span>
            <span className="section-link">last {sessions.length}</span>
          </div>
          <div className="card">
            {sessions.length === 0 && (
              <div className="empty" style={{ padding: 14 }}>
                No sessions yet.
              </div>
            )}
            {sessions.map((s) => (
              <div className="owner-item" key={s.id}>
                <div className="owner-name">
                  {s.username} · {s.focus}
                </div>
                <div className="owner-meta">
                  {s.day} · {s.sets} sets · {s.reps} reps · {s.level}
                </div>
              </div>
            ))}
          </div>

          <button type="button" className="btn btn-secondary" onClick={leave} style={{ marginTop: 4 }}>
            Leave owner view
          </button>
        </>
      )}

      <button type="button" className="btn btn-secondary" onClick={onBack} style={{ marginTop: 10 }}>
        Back to Profile
      </button>
    </div>
  );
}
