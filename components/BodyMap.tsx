"use client";

import type { Muscle } from "@/lib/muscles";

/**
 * Front and back body diagrams.
 *
 * One silhouette per side, then the muscle groups drawn on top of it: shapes for
 * the torso, capsule strokes for the limbs. Grey when a group is not part of
 * today's focus, red when it is, and a tap toggles it. Everything is geometry,
 * so it is sharp at any size and follows the theme.
 */
type Region =
  | { kind: "shape"; id: Muscle; d: string }
  | { kind: "capsule"; id: Muscle; x1: number; y1: number; x2: number; y2: number };

const TORSO =
  "M43 44h34c5 0 8 4 7 9l-4 26c-1 6-1 10-1 15v22c0 4-3 6-7 6H55c-4 0-7-2-7-6V94c0-5 0-9-1-15l-4-26c-1-5 2-9 7-9z";

/** Limbs as strokes: the silhouette uses a wider stroke, the region sits inside it. */
const LIMBS: [number, number, number, number][] = [
  [41, 50, 31, 92],
  [31, 92, 26, 134],
  [79, 50, 89, 92],
  [89, 92, 94, 134],
  [52, 118, 50, 178],
  [50, 178, 47, 234],
  [68, 118, 70, 178],
  [70, 178, 73, 234],
];

const FRONT: Region[] = [
  { kind: "capsule", id: "shoulders", x1: 42, y1: 50, x2: 40, y2: 62 },
  { kind: "capsule", id: "shoulders", x1: 78, y1: 50, x2: 80, y2: 62 },
  { kind: "shape", id: "chest", d: "M44 52h14v14c0 4-3 6-7 6h-3c-3 0-4-2-4-5z" },
  { kind: "shape", id: "chest", d: "M76 52H62v14c0 4 3 6 7 6h3c3 0 4-2 4-5z" },
  { kind: "shape", id: "abs", d: "M54 74h12v26c0 4-2 6-6 6s-6-2-6-6z" },
  { kind: "capsule", id: "biceps", x1: 40, y1: 58, x2: 32, y2: 88 },
  { kind: "capsule", id: "biceps", x1: 80, y1: 58, x2: 88, y2: 88 },
  { kind: "capsule", id: "quads", x1: 52, y1: 124, x2: 50, y2: 174 },
  { kind: "capsule", id: "quads", x1: 68, y1: 124, x2: 70, y2: 174 },
  { kind: "capsule", id: "calves", x1: 50, y1: 184, x2: 47, y2: 228 },
  { kind: "capsule", id: "calves", x1: 70, y1: 184, x2: 73, y2: 228 },
];

const BACK: Region[] = [
  { kind: "shape", id: "back", d: "M44 48h32c4 0 6 3 5 7l-4 26c-1 6-1 10-1 15v8c0 3-2 5-5 5H50c-3 0-5-2-5-5v-8c0-5 0-9-1-15l-4-26c-1-4 1-7 4-7z" },
  { kind: "capsule", id: "triceps", x1: 40, y1: 58, x2: 32, y2: 88 },
  { kind: "capsule", id: "triceps", x1: 80, y1: 58, x2: 88, y2: 88 },
  { kind: "shape", id: "glutes", d: "M52 106h8v18h-8z" },
  { kind: "shape", id: "glutes", d: "M60 106h8v18h-8z" },
  { kind: "capsule", id: "hamstrings", x1: 52, y1: 128, x2: 50, y2: 172 },
  { kind: "capsule", id: "hamstrings", x1: 68, y1: 128, x2: 70, y2: 172 },
  { kind: "capsule", id: "calves", x1: 50, y1: 184, x2: 47, y2: 228 },
  { kind: "capsule", id: "calves", x1: 70, y1: 184, x2: 73, y2: 228 },
];

function Figure({
  regions,
  selected,
  onToggle,
  label,
}: {
  regions: Region[];
  selected: Set<Muscle>;
  onToggle: (m: Muscle) => void;
  label: string;
}) {
  const cls = (id: Muscle) => `body-part${selected.has(id) ? " on" : ""}`;

  return (
    <div className="bodymap-figure">
      <svg viewBox="0 0 120 250" role="group" aria-label={`${label} body`}>
        {/* the silhouette the regions sit on */}
        <g className="body-base">
          <circle cx="60" cy="22" r="11.5" />
          <rect x="54" y="31" width="12" height="9" rx="3" />
          <path d={TORSO} />
          {LIMBS.map(([x1, y1, x2, y2], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth="13" strokeLinecap="round" />
          ))}
        </g>

        {regions.map((r, i) =>
          r.kind === "shape" ? (
            <path key={`${r.id}-${i}`} className={cls(r.id)} d={r.d} onClick={() => onToggle(r.id)} />
          ) : (
            <line
              key={`${r.id}-${i}`}
              className={cls(r.id)}
              x1={r.x1}
              y1={r.y1}
              x2={r.x2}
              y2={r.y2}
              strokeWidth="11"
              strokeLinecap="round"
              onClick={() => onToggle(r.id)}
            />
          ),
        )}
      </svg>
      <span className="bodymap-cap">{label}</span>
    </div>
  );
}

export default function BodyMap({
  selected,
  onToggle,
}: {
  selected: Set<Muscle>;
  onToggle: (m: Muscle) => void;
}) {
  return (
    <div className="bodymap">
      <Figure regions={FRONT} selected={selected} onToggle={onToggle} label="Front" />
      <Figure regions={BACK} selected={selected} onToggle={onToggle} label="Back" />
    </div>
  );
}
