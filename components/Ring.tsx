"use client";

/**
 * A progress ring. One SVG circle, animated with stroke-dashoffset on the
 * compositor, so it stays smooth on a mid-range phone. Used for the set timer
 * and for how close the next level is.
 */
export default function Ring({
  value,
  size = 56,
  stroke = 4,
  children,
  tone = "accent",
}: {
  /** 0..1 */
  value: number;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
  tone?: "accent" | "ok";
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth={stroke}
        />
        <circle
          className={`ring-fill ${tone}`}
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      {children ? <div className="ring-inner">{children}</div> : null}
    </div>
  );
}
