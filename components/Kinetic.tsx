"use client";

/**
 * Display text that arrives letter by letter, each letter rising and settling
 * with a spring. Only used for headlines and the wordmark: body copy stays
 * still so it stays readable.
 */
export default function Kinetic({
  text,
  className = "",
  delay = 0,
  step = 26,
}: {
  text: string;
  className?: string;
  delay?: number;
  step?: number;
}) {
  return (
    <span className={`kinetic ${className}`}>
      {Array.from(text).map((ch, i) => (
        <span
          key={`${ch}-${i}`}
          className="kinetic-letter"
          style={{ animationDelay: `${delay + i * step}ms` }}
        >
          {ch === " " ? "\u00A0" : ch}
        </span>
      ))}
    </span>
  );
}
