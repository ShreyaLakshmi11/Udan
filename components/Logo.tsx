/**
 * The Udan mark: a core, three bars of a waveform knocked into it, an open orbit
 * and one satellite in the gap. Sound and movement, no dumbbell.
 *
 * Drawn with the theme's own tokens, so the same component is the light-on-dark
 * mark in dark mode and the dark-on-light mark in light mode. The bars use the
 * page ground, which makes them read as knocked out of the core at any size.
 */
export default function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
      className="logo-mark"
    >
      <circle
        cx="12"
        cy="12"
        r="10.1"
        stroke="var(--ink)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray="40 22"
        transform="rotate(22 12 12)"
      />
      <circle cx="12" cy="12" r="5.3" fill="var(--accent)" />
      <rect x="9.05" y="10.35" width="1.35" height="3.3" rx="0.675" fill="var(--bg)" />
      <rect x="11.33" y="9.1" width="1.35" height="5.8" rx="0.675" fill="var(--bg)" />
      <rect x="13.61" y="10.35" width="1.35" height="3.3" rx="0.675" fill="var(--bg)" />
      <circle cx="19.14" cy="4.86" r="1.45" fill="var(--ink)" />
    </svg>
  );
}
