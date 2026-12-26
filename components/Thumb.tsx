"use client";

import PatternIcon from "./PatternIcon";
import EquipmentIcon from "./EquipmentIcon";
import { getExercise } from "@/lib/exercises";

/**
 * An exercise thumbnail: the movement's glyph on a soft tile, with the equipment
 * as a small mark in the corner. Same size and treatment every time, so a row of
 * them reads as one set rather than a pile of icons.
 */
export default function Thumb({
  exerciseId,
  size = "md",
}: {
  exerciseId: string;
  size?: "sm" | "md" | "lg";
}) {
  const ex = getExercise(exerciseId);
  const px = size === "lg" ? 30 : size === "sm" ? 18 : 23;
  const eq = size === "sm" ? 9 : 11;
  return (
    <span className={`thumb ${size === "sm" ? "sm" : size === "lg" ? "lg" : ""}`}>
      <PatternIcon pattern={ex?.pattern ?? "cardio"} size={px} />
      <span className="thumb-eq">
        <EquipmentIcon equipment={ex?.equipment ?? "none"} size={eq} />
      </span>
    </span>
  );
}
