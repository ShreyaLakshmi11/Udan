import { createHash } from "node:crypto";
import { Pool, type PoolClient } from "pg";

/**
 * The Postgres side of Udan: session history that survives the tab.
 *
 * Nothing here is required for the app to run. If no connection string is set,
 * `dbConfigured()` is false and every caller quietly falls back to the browser's
 * localStorage, so a missing env var can never break the demo.
 *
 * On Vercel, adding a Postgres store from the dashboard injects the URL for you.
 * We accept whichever name it uses (Neon, Supabase, Prisma Postgres and the
 * generic Vercel Postgres all differ), so there is nothing to hand-build.
 */

const URL_VARS = [
  "DATABASE_URL",
  "POSTGRES_URL",
  "POSTGRES_PRISMA_URL",
  "POSTGRES_URL_NON_POOLING",
  "DATABASE_URL_UNPOOLED",
  "STORAGE_URL",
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

const SCHEMA = `
create table if not exists users (
  id           text primary key,
  display_name text,
  created_at   timestamptz not null default now()
);

create table if not exists sessions (
  id               text primary key,
  user_id          text not null references users(id) on delete cascade,
  started_at       timestamptz not null,
  finished_at      timestamptz not null,
  focus            text not null,
  language         text not null,
  total_sets       integer not null default 0,
  total_reps       integer not null default 0,
  duration_seconds integer not null default 0
);

create table if not exists sets (
  id           bigserial primary key,
  session_id   text not null references sessions(id) on delete cascade,
  exercise_key text not null,
  set_index    integer not null,
  reps         integer not null default 0,
  completed_at timestamptz,
  form_flags   text[] not null default '{}'
);

create index if not exists sessions_by_user on sessions (user_id, finished_at desc);
create index if not exists sets_by_session on sets (session_id, set_index);
`;

/**
 * Creates the three tables the first time any history route is used, so she
 * never has to run SQL by hand. Cached per process; a failure clears the cache
 * so the next request tries again instead of failing forever.
 */
export async function ensureSchema(): Promise<void> {
  if (!g.__udanSchema) {
    g.__udanSchema = (async () => {
      const client = await pool().connect();
      try {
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

/**
 * The device token is the user. We store a hash of it, so the raw token only
 * ever lives in that browser's localStorage, never in the database.
 */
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

export function userIdFromToken(token: string): string {
  return createHash("sha256").update(`udan:${token}`).digest("hex").slice(0, 32);
}

const TOKEN_RE = /^[A-Za-z0-9_-]{8,100}$/;

export function readDeviceToken(req: Request, body?: { device?: unknown }): string | null {
  const header = req.headers.get("x-udan-device");
  const raw = typeof header === "string" && header.trim() ? header.trim() : typeof body?.device === "string" ? body.device.trim() : "";
  return TOKEN_RE.test(raw) ? raw : null;
}
