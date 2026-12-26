"use client";

/**
 * A short particle burst. Twenty-eight spans, transform and opacity only, gone
 * in under two seconds. Used on session done and on a level up.
 */
const COLORS = ["#ffb020", "#ff6a3d", "#ff3d7f", "#ffd479", "#3ddc97"];

export default function Confetti({ count = 28 }: { count?: number }) {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => {
        const left = (i * 37) % 100;
        const delay = (i % 9) * 55;
        const drift = ((i % 5) - 2) * 26;
        const color = COLORS[i % COLORS.length];
        return (
          <span
            key={i}
            style={{
              left: `${left}%`,
              background: color,
              animationDelay: `${delay}ms`,
              ["--drift" as string]: `${drift}px`,
              ["--spin" as string]: `${180 + (i % 5) * 90}deg`,
            }}
          />
        );
      })}
    </div>
  );
}
