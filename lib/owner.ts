"use client";

/**
 * The owner passcode, kept for the life of this tab only.
 *
 * sessionStorage, never localStorage: a reload keeps it, closing the tab
 * forgets it, and it never appears in a URL. The server still checks it on
 * every /api/admin call, so this is a convenience, not the gate.
 */
const KEY = "udan.owner.passcode.v1";

export function ownerPasscode(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
}

export function saveOwnerPasscode(passcode: string): void {
  if (typeof window === "undefined") return;
  try {
    if (passcode) window.sessionStorage.setItem(KEY, passcode);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the passcode just is not remembered */
  }
}

export function clearOwnerPasscode(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
