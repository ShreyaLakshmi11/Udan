import type { Equipment } from "@/lib/types";

/**
 * Equipment reference pictures, drawn as inline SVG so there is nothing to load,
 * nothing to license, and they work offline in a demo. Stroke-only, one colour,
 * readable at 36-48px.
 */
export default function EquipmentIcon({
  equipment,
  size = 40,
}: {
  equipment: Equipment;
  size?: number;
}) {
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

  switch (equipment) {
    case "dumbbell":
      return (
        <svg {...common}>
          <rect x="1.6" y="9" width="2.2" height="6" rx="1" />
          <rect x="4.4" y="7.2" width="2.6" height="9.6" rx="1.1" />
          <path d="M7 12h10" />
          <rect x="17" y="7.2" width="2.6" height="9.6" rx="1.1" />
          <rect x="20.2" y="9" width="2.2" height="6" rx="1" />
        </svg>
      );
    case "barbell":
      return (
        <svg {...common}>
          <path d="M1.6 12h20.8" strokeWidth="2" />
          <rect x="4.6" y="7.4" width="2" height="9.2" rx="0.9" />
          <rect x="7.2" y="9" width="1.8" height="6" rx="0.8" />
          <rect x="17.4" y="7.4" width="2" height="9.2" rx="0.9" />
          <rect x="15" y="9" width="1.8" height="6" rx="0.8" />
        </svg>
      );
    case "machine":
      return (
        <svg {...common}>
          <path d="M4 21V4h8" />
          <rect x="14.6" y="4.6" width="5.4" height="3" rx="1" />
          <rect x="14.6" y="8.8" width="5.4" height="3" rx="1" />
          <path d="M14.6 6.1h-2.1" />
          <path d="M4 13.4h4.2" />
          <path d="M8.2 13.4v3.2" />
          <path d="M6.6 16.6h3.2" />
        </svg>
      );
    case "cable":
      return (
        <svg {...common}>
          <path d="M3.4 21V5.2h8.2" />
          <circle cx="14.4" cy="5.2" r="2.6" />
          <path d="M14.4 7.8v6.4" />
          <path d="M11 14.2h6.8" />
          <path d="M12.4 14.2v2.4" />
          <path d="M16.4 14.2v2.4" />
        </svg>
      );
    case "none":
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="4.6" r="2.2" />
          <path d="M12 6.8v5.8" />
          <path d="M12 8.6 7.8 10.8" />
          <path d="M12 8.6l4.2 2.2" />
          <path d="M12 12.6 9 19.6" />
          <path d="M12 12.6l3 7" />
        </svg>
      );
  }
}
