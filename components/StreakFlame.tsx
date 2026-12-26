"use client";

/** A flame that grows with the streak. Honest: one day is a small flame. */
export default function StreakFlame({ streak }: { streak: number }) {
  const scale = streak <= 0 ? 0.6 : Math.min(1.5, 0.8 + streak * 0.12);
  return (
    <span className={`flame${streak > 1 ? " lit" : ""}`} style={{ transform: `scale(${scale})` }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width="14" height="14">
        <path
          d="M12 2c3.1 4.2 5.5 6.6 5.5 10.2A5.5 5.5 0 0 1 12 17.7a5.5 5.5 0 0 1-5.5-5.5C6.5 8.9 8.4 6.6 12 2Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}
