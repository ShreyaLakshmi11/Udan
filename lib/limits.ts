/**
 * A cheap guard so a public link cannot drain her Sarvam credits.
 *
 * Two limits, both in memory and per process (a cold start resets them, which is
 * fine for a five-day demo):
 *
 *   1. per IP: 60 calls a minute, sliding window. A real workout is a handful of
 *      calls a minute, so this never touches her own demo, but a loop stops dead.
 *   2. global: 400 calls a day across the whole process, sized from a ~1,100 unit
 *      balance so a worst-case day still leaves most of it for the next one.
 *
 * Blocked calls are not counted, so a blocked client cannot extend its own window.
 */

const WINDOW_MS = 60_000;
const PER_IP_PER_WINDOW = 60;
const DAILY_CAP = Math.max(20, Number(process.env.UDAN_DAILY_CALL_CAP || 400));

interface Bucket {
  hits: number[];
}

const buckets = new Map<string, Bucket>();
let dayKey = "";
let dayCount = 0;

function todayKey(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}

function rollDay(): void {
  const key = todayKey();
  if (key !== dayKey) {
    dayKey = key;
    dayCount = 0;
  }
}

export type LimitVerdict =
  | { ok: true }
  | { ok: false; status: 429; error: string; detail: string };

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

/** Counts one Sarvam-spending call, or refuses it. */
export function takeCall(ip: string): LimitVerdict {
  rollDay();
  const now = Date.now();

  const bucket = buckets.get(ip) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < WINDOW_MS);

  if (bucket.hits.length >= PER_IP_PER_WINDOW) {
    buckets.set(ip, bucket);
    return {
      ok: false,
      status: 429,
      error: "Too many requests from this device. Try again in a minute.",
      detail: "ip_rate_limit",
    };
  }

  if (dayCount >= DAILY_CAP) {
    return {
      ok: false,
      status: 429,
      error: "Udan has used up today's voice budget. Try again tomorrow.",
      detail: "daily_cap",
    };
  }

  bucket.hits.push(now);
  buckets.set(ip, bucket);
  dayCount += 1;

  // Keep the map from growing without bound on a busy day.
  if (buckets.size > 4000) {
    for (const [key, value] of buckets) {
      if (!value.hits.some((t) => now - t < WINDOW_MS)) buckets.delete(key);
    }
  }

  return { ok: true };
}

/** Read-only view, for /api/health. */
export function limitStatus(): { dailyCap: number; usedToday: number; perIpPerMinute: number } {
  rollDay();
  return { dailyCap: DAILY_CAP, usedToday: dayCount, perIpPerMinute: PER_IP_PER_WINDOW };
}
