/**
 * The reminder that brings her back.
 *
 * Two halves. The pop-up is drawn by the app itself, so it works on any phone
 * with nothing switched on. The system notification is the half that reaches
 * her when the app is in the background: it needs the phone's permission, and
 * it is offered from the pop-up and from Profile rather than asked for on the
 * first screen.
 *
 * Nothing here is stored on a server: the switch, the snooze and the hour all
 * live in this browser, under the name signed in, with the rest of the profile.
 */

import { userSlug } from "./storage";

const ON_KEY = "udan.reminder.v1";
const SNOOZE_KEY = "udan.reminder.snooze.v1";

/** The reminder is a personal setting: one name's switch is not another's. */
function key(base: string): string {
  const slug = userSlug();
  return slug ? `${base}.${slug}` : base;
}

/** 6 pm local, the same hour the evening nudge on the first tab uses. */
export const REMINDER_HOUR = 18;

export function loadReminderOn(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(key(ON_KEY)) !== "off";
  } catch {
    return true;
  }
}

export function saveReminderOn(on: boolean): void {
  try {
    window.localStorage.setItem(key(ON_KEY), on ? "on" : "off");
  } catch {
    /* storage blocked: the switch still holds for this visit */
  }
}

/** When "later" runs out, in epoch ms. 0 means nothing is snoozed. */
export function loadSnooze(): number {
  if (typeof window === "undefined") return 0;
  try {
    const n = Number(window.localStorage.getItem(key(SNOOZE_KEY)));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function snoozeFor(minutes: number): number {
  const at = Date.now() + minutes * 60_000;
  try {
    window.localStorage.setItem(key(SNOOZE_KEY), String(at));
  } catch {
    /* storage blocked */
  }
  return at;
}

export function clearSnooze(): void {
  try {
    window.localStorage.removeItem(key(SNOOZE_KEY));
  } catch {
    /* storage blocked */
  }
}

export type NotifyState = "unsupported" | "default" | "granted" | "denied";

export function notifyState(): NotifyState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  const p = window.Notification.permission;
  return p === "granted" || p === "denied" ? p : "default";
}

/** Only ever called from a tap: browsers refuse the prompt otherwise. */
export async function askNotify(): Promise<boolean> {
  if (notifyState() !== "default") return notifyState() === "granted";
  try {
    const p = await window.Notification.requestPermission();
    return p === "granted";
  } catch {
    return false;
  }
}

/** One notification per reminder. Silent when the phone has not allowed it. */
export function showNotification(title: string, body: string): void {
  if (notifyState() !== "granted") return;
  try {
    new window.Notification(title, { body, tag: "udan-reminder", icon: "/icon-192.png" });
  } catch {
    /* some browsers throw when the page is not visible; the pop-up still stands */
  }
}
