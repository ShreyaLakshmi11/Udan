import { createHash, timingSafeEqual } from "node:crypto";
import { Pool, type PoolClient } from "pg";

/**
 * The Postgres side of Udan: usernames, finished sessions and their sets.
 *
 * Nothing here is required for the app to run. If no connection string is set,
 * `dbConfigured()` is false and every caller quietly falls back to the browser's
 * localStorage, so a missing env var can never break the demo.
 *
 * DATABASE_URL is the name to set (a Neon connection string). The other names
 * are accepted because hosted Postgres stores inject their own.
 */

const URL_VARS = [
  "DATABASE_URL",
  "POSTGRES_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_URL_NON_POOLING",
  "UDAN_DATABASE_URL",
];

function connectionString(): string | null {
  for (const name of URL_VARS) {
    const value = process.env[name];
    if (value && value.trim()) return value.trim();
  }
  return null;
}

export function dbConfigured(): boolean {
  return connectionString() !== null;
}

/** Which env var we found, for the health route. Never the value. */
export function dbSource(): string | null {
  for (const name of URL_VARS) {
    const value = process.env[name];
    if (value && value.trim()) return name;
  }
  return null;
}

type GlobalWithPool = typeof globalThis & { __udanPool?: Pool; __udanSchema?: Promise<void> };

const g = globalThis as GlobalWithPool;

function pool(): Pool {
  if (g.__udanPool) return g.__udanPool;
  const url = connectionString();
  if (!url) throw new Error("No database configured");
  const isLocal = /(^|@)(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url);
  const noSsl = /sslmode=disable/.test(url);
  g.__udanPool = new Pool({
    connectionString: url,
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,
    ssl: isLocal || noSsl ? undefined : { rejectUnauthorized: false },
  });
  g.__udanPool.on("error", (err) => {
    console.error("Postgres pool error:", err.message);
  });
  return g.__udanPool;
}

/**
 * Three tables, no more.
 *
 * `users` is keyed by the username she types. The token hash is the private
 * handle the browser carries, so no route ever takes a username from the URL:
 * the server looks the user up from the token and only ever answers with that
 * user's own rows. `sets.reps` is the count for a rep set and the seconds held
 * for a timed one; `dose` and `unit` keep the target as it was shown.
 */
export const SCHEMA = `
create table if not exists users (
  username   text primary key,
  token_hash text not null unique,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);

create table if not exists sessions (
  id          text primary key,
  username    text not null references users(username) on delete cascade,
  day         date not null,
  focus       text not null,
  sets        integer not null default 0,
  reps        integer not null default 0,
  points      integer not null default 0,
  level       text not null default 'beginner',
  finished_at timestamptz not null default now()
);

create table if not exists sets (
  id         bigserial primary key,
  session_id text not null references sessions(id) on delete cascade,
  exercise   text not null,
  dose       text not null default '',
  unit       text not null default 'reps',
  reps       integer not null default 0,
  done_at    timestamptz
);

create index if not exists sessions_by_user on sessions (username, finished_at desc);
create index if not exists sets_by_session on sets (session_id);
`;

/**
 * An earlier build of this app stored history against a hashed device id in
 * `sessions.user_id`. That shape cannot hold a username, so it is replaced once,
 * before the tables above are created. Only that old shape is touched.
 */
const LEGACY_GUARD = `
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_name = 'sessions' and column_name = 'user_id'
  ) then
    drop table if exists sets;
    drop table if exists sessions;
    drop table if exists users;
  end if;
end $$;
`;

/**
 * Creates the tables the first time any route needs them, so she never has to
 * run SQL by hand. Cached per process; a failure clears the cache so the next
 * request tries again instead of failing forever.
 */
export async function ensureSchema(): Promise<void> {
  if (!g.__udanSchema) {
    g.__udanSchema = (async () => {
      const client = await pool().connect();
      try {
        await client.query(LEGACY_GUARD);
        await client.query(SCHEMA);
      } finally {
        client.release();
      }
    })().catch((err) => {
      g.__udanSchema = undefined;
      throw err;
    });
  }
  return g.__udanSchema;
}

export async function query<T extends object>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureSchema();
  const result = await pool().query(text, params);
  return result.rows as T[];
}

/** One session's rows go in together or not at all. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema();
  const client = await pool().connect();
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (err) {
    await client.query("rollback").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * The browser token is the credential. The server stores only its hash, so the
 * raw token lives in that browser's localStorage and nowhere else.
 */
export function tokenHash(token: string): string {
  return createHash("sha256").update(`udan:${token}`).digest("hex").slice(0, 32);
}

/** The username as the key: trimmed, collapsed, 24 characters, lower case. */
export function usernameKey(name: unknown): string {
  const raw = typeof name === "string" ? name : "";
  return raw.trim().replace(/\s+/g, " ").slice(0, 24).toLowerCase();
}

const TOKEN_RE = /^[A-Za-z0-9_-]{8,100}$/;

export function readDeviceToken(req: Request, body?: { device?: unknown }): string | null {
  const header = req.headers.get("x-udan-device");
  const raw = typeof header === "string" && header.trim() ? header.trim() : typeof body?.device === "string" ? body.device.trim() : "";
  return TOKEN_RE.test(raw) ? raw : null;
}

/** The owner passcode, compared in constant time. Null when not configured. */
export function adminPasscode(): string | null {
  const value = process.env.ADMIN_PASSCODE;
  return value && value.trim() ? value.trim() : null;
}

export function passcodeMatches(given: string | null): boolean {
  const expected = adminPasscode();
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
