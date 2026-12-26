"use client";

/**
 * Udan's face. It is a voice coach, so the thing that makes the app feel alive
 * is a character that reacts to what is happening: idle, listening, cheering
 * her on, and celebrating at the end. Pure SVG plus CSS animations on
 * transforms, so it costs nothing on a phone.
 */
export type MascotState = "idle" | "listening" | "thinking" | "speaking" | "rest" | "celebrate";

export default function Mascot({ state = "idle", size = 64 }: { state?: MascotState; size?: number }) {
  return (
    <div className={`mascot ${state}`} style={{ width: size, height: size }} aria-hidden="true">
      <span className="mascot-glow" />
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <defs>
          <linearGradient id="mascotBody" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffd479" />
            <stop offset="55%" stopColor="#ffb020" />
            <stop offset="100%" stopColor="#ff6a3d" />
          </linearGradient>
        </defs>
        <ellipse className="mascot-shadow" cx="32" cy="57" rx="16" ry="4" />
        <path
          className="mascot-body"
          d="M32 6c12.2 0 21 8.6 21 20.5 0 12.6-9.4 22-21 22S11 39.1 11 26.5C11 14.6 19.8 6 32 6Z"
          fill="url(#mascotBody)"
        />
        <circle className="mascot-eye eye-l" cx="25" cy="25" r="3.1" fill="#2a1200" />
        <circle className="mascot-eye eye-r" cx="39" cy="25" r="3.1" fill="#2a1200" />
        <path className="mascot-mouth" d="M25 34c2.4 2.6 5.2 3.9 7 3.9s4.6-1.3 7-3.9" fill="none" stroke="#2a1200" strokeWidth="2.4" strokeLinecap="round" />
        <circle className="mascot-cheek cheek-l" cx="19.5" cy="32" r="2.6" fill="#ff3d7f" opacity="0.35" />
        <circle className="mascot-cheek cheek-r" cx="44.5" cy="32" r="2.6" fill="#ff3d7f" opacity="0.35" />
      </svg>
    </div>
  );
}
