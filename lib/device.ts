"use client";

/**
 * Who "you" are without a login.
 *
 * On the first visit the browser mints a random token and keeps it in
 * localStorage. The server hashes it and treats that as the user, so there is
 * no password, no email and nothing to forget. The same token travels in the
 * `x-udan-device` header on every history call.
 */

const TOKEN_KEY = "udan.device.v1";
const NAME_KEY = "udan.name.v1";

function randomToken(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID().replace(/-/g, "");
    }
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    /* fall through */
  }
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function deviceToken(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(TOKEN_KEY);
    if (existing && existing.length >= 8) return existing;
    const fresh = randomToken();
    window.localStorage.setItem(TOKEN_KEY, fresh);
    return fresh;
  } catch {
    return "";
  }
}

export function displayName(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(NAME_KEY) || "";
  } catch {
    return "";
  }
}

export function saveDisplayName(name: string): void {
  if (typeof window === "undefined") return;
  try {
    const clean = name.trim().slice(0, 60);
    if (clean) window.localStorage.setItem(NAME_KEY, clean);
    else window.localStorage.removeItem(NAME_KEY);
  } catch {
    /* storage blocked */
  }
}
