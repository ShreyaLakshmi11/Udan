"use client";

import type { Pattern } from "@/lib/types";

/**
 * One glyph per movement pattern, drawn on the same 24 grid with the same 1.6
 * stroke as the equipment icons. Ten shapes, so a plan of four exercises never
 * looks like four copies of the same picture.
 */
export default function PatternIcon({ pattern, size = 24 }: { pattern: Pattern; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (pattern) {
    case "squat":
      return (
        <svg {...common}>
          <circle cx="12" cy="4.4" r="2" />
          <path d="M12 6.6v4.2" />
          <path d="M6 7.4h12" />
          <path d="M12 10.8 8.6 14l1.6 3.2" />
          <path d="M12 10.8 15.4 14l-1.6 3.2" />
          <path d="M7.4 21h9.2" />
        </svg>
      );
    case "hinge":
      return (
        <svg {...common}>
          <circle cx="6.4" cy="6" r="2" />
          <path d="M8.2 7.4 15 11.6" />
          <path d="M15 11.6v6.6" />
          <path d="M10.4 8.6 9 12.4" />
          <path d="M15 18.2h4.4" />
        </svg>
      );
    case "press":
      return (
        <svg {...common}>
          <circle cx="12" cy="9.4" r="2" />
          <path d="M12 11.6v5.6" />
          <path d="M8.4 13.6 12 12l3.6 1.6" />
          <path d="M12 6.4V4" />
          <path d="M5.6 4h12.8" />
          <path d="M8.6 21h6.8" />
        </svg>
      );
    case "pull":
      return (
        <svg {...common}>
          <circle cx="12" cy="10.4" r="2" />
          <path d="M12 12.6v5" />
          <path d="M12 5.2V3.4" />
          <path d="M4.4 3.4h15.2" />
          <path d="M12 7.6 9.2 10" />
          <path d="M12 7.6 14.8 10" />
          <path d="M8.8 21h6.4" />
        </svg>
      );
    case "curl":
      return (
        <svg {...common}>
          <circle cx="9" cy="4.6" r="2" />
          <path d="M9 6.8v7" />
          <path d="M9 13.8 6 21" />
          <path d="M9 13.8 12 21" />
          <path d="M9 8.6l4 2.6 1.4-2" />
          <path d="M15.6 8h2.8" />
          <path d="M15.6 9.6h2.8" />
        </svg>
      );
    case "raise":
      return (
        <svg {...common}>
          <circle cx="10" cy="4.6" r="2" />
          <path d="M10 6.8v7" />
          <path d="M10 13.8 7.4 21" />
          <path d="M10 13.8 12.6 21" />
          <path d="M10 8.6h8.4" />
          <circle cx="20" cy="8.6" r="1.6" />
        </svg>
      );
    case "core":
      return (
        <svg {...common}>
          <circle cx="5.6" cy="9" r="1.9" />
          <path d="M7.4 9.6h11.2" />
          <path d="M18.6 9.6 21 12" />
          <path d="M11 9.6v4.2" />
          <path d="M15.6 9.6v4.2" />
          <path d="M4.4 15.4h6" />
        </svg>
      );
    case "lunge":
      return (
        <svg {...common}>
          <circle cx="11" cy="4.4" r="2" />
          <path d="M11 6.6v5.2" />
          <path d="M11 11.8 7.4 15.4l1.2 5.4" />
          <path d="M11 11.8 15.4 13.4l.6 6.8" />
          <path d="M4.6 21h14.8" />
        </svg>
      );
    case "calf":
      return (
        <svg {...common}>
          <circle cx="12" cy="4.4" r="2" />
          <path d="M12 6.6v7.4" />
          <path d="M12 14 9.6 20.4" />
          <path d="M12 14l2.4 6.4" />
          <path d="M6.6 21h10.8" />
          <path d="M17.4 16.4V9.6M15.4 11.6l2-2 2 2" />
        </svg>
      );
    case "cardio":
    default:
      return (
        <svg {...common}>
          <circle cx="13.4" cy="4.4" r="2" />
          <path d="M13.4 6.6 11 10.4l3 1.6 1 5" />
          <path d="M11 10.4 7 12.4" />
          <path d="M14 12 17.6 13.4" />
          <path d="M9.4 21l1.6-4.4" />
          <path d="M15 21l-1.4-4" />
        </svg>
      );
  }
}
