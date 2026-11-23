import * as React from "react";
import { FOOD_ICONS, FOOD_TINT_VAR, type FoodIconName } from "./food-icons";

export interface FoodIconProps {
  name: FoodIconName;
  /** The icon's size in px (default 28). */
  size?: number;
  /** Draw it on its tinted tile, this many px square (rounded a third). */
  tile?: number;
  className?: string;
}

/** One food icon from the set (TM-3); decorative, so hidden from screen readers. */
export function FoodIcon({ name, size = 28, tile, className }: FoodIconProps) {
  const def = FOOD_ICONS[name];
  const svg = (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-food-icon={name} className={tile ? undefined : className}>
      {def.shapes.map((shape, i) => (
        <path key={i} d={shape.d} fill={shape.f} />
      ))}
    </svg>
  );
  if (!tile) return svg;
  return (
    <span
      className={className}
      data-food-tile={name}
      style={{ width: tile, height: tile, borderRadius: Math.round(tile / 3), background: FOOD_TINT_VAR[def.tint], display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
    >
      {svg}
    </span>
  );
}
