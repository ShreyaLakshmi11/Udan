"use client";

import type { GameStats } from "@/lib/gamify";

/**
 * Post to X. No SDK, no image, no share sheet: one intent URL with the real
 * numbers in the text and the live app as the link. The streak, the points and
 * the link are all in the post; nothing is posted from a server and nothing
 * leaves the phone until she taps.
 */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://udan-umber.vercel.app";

export function shareText(stats: GameStats): string {
  const streak =
    stats.streak >= 1 ? `${stats.streak}-day streak` : "back at it";
  const sessions =
    stats.sessions === 1 ? "1 session" : `${stats.sessions} sessions`;
  return [
    `${streak} on Udan.`,
    `${sessions}, ${stats.points} points.`,
    "A hands-free gym coach that talks you through every set in your language.",
  ].join(" ");
}

export function shareUrl(stats: GameStats): string {
  const params = new URLSearchParams({ text: shareText(stats), url: SITE_URL });
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}

function XIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.5 3h3.2l-7 8 8.2 10h-6.4l-5-6.1L4.7 21H1.5l7.5-8.6L1.1 3h6.6l4.5 5.6L17.5 3Zm-1.1 16h1.8L7.7 4.8H5.8L16.4 19Z" />
    </svg>
  );
}

export default function ShareButton({
  stats,
  label = "Share on X",
}: {
  stats: GameStats;
  label?: string;
}) {
  return (
    <a
      className="btn btn-ghost share-btn"
      href={shareUrl(stats)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
    >
      <XIcon />
      {label}
    </a>
  );
}
