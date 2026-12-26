"use client";

/**
 * A slow ticker of the numbers that matter. The same line is repeated twice so
 * the loop has no seam.
 */
export default function Marquee({ items }: { items: string[] }) {
  const line = items.join("   ·   ");
  return (
    <div className="marquee" aria-label={line}>
      <div className="marquee-track">
        <span>{line}</span>
        <span aria-hidden="true">{line}</span>
      </div>
    </div>
  );
}
