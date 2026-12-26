"use client";

/**
 * The one moving thing on the first screen: her voice going in, the coach
 * answering. Pure CSS, one small SVG, no video and no JavaScript timers, so it
 * costs nothing on a phone and never blocks the page.
 */
export default function VoiceLoop() {
  return (
    <div className="voice-loop" role="img" aria-label="Your voice goes in, the coach answers out loud">
      <div className="vl-mic">
        <span className="vl-ring" />
        <span className="vl-ring vl-ring-2" />
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <rect x="9" y="2.5" width="6" height="11" rx="3" fill="currentColor" />
          <path
            d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="vl-bars" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>

      <div className="vl-reply">
        <span className="vl-dot" />
        <span className="vl-text">Next set. Ready?</span>
      </div>
    </div>
  );
}
