import type { DropZone } from "./types";

/**
 * Fraction of width/height that resolves to an edge zone when the cursor is
 * inside the body region. `0.25` means the outer quarter of each axis.
 */
export const EDGE_THRESHOLD = 0.25;

export type ZoneGeometryInput = {
  /** Absolute cursor position (viewport coords). */
  readonly cursor: { readonly x: number; readonly y: number };
  /** Bounding rect of the TabStack container. */
  readonly stackRect: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
  };
  /** Absolute y where the tab bar ends. Cursor above this = tab-bar region. */
  readonly tabBarBottom: number;
  /**
   * Absolute x midpoints of the tab chips, left-to-right. Used only when the
   * cursor is in the tab-bar region to compute an insertion index.
   */
  readonly tabMidpointsX: readonly number[];
};

/**
 * Resolve the drop zone under the cursor. Zones never overlap. The caller
 * is responsible for only invoking this when a drag is active.
 */
export function computeZone(input: ZoneGeometryInput): DropZone {
  const { cursor, stackRect, tabBarBottom, tabMidpointsX } = input;

  if (cursor.y < tabBarBottom) {
    let index = tabMidpointsX.length;
    for (let i = 0; i < tabMidpointsX.length; i++) {
      if (cursor.x < tabMidpointsX[i]) {
        index = i;
        break;
      }
    }
    return { kind: "reorder", index };
  }

  const bodyTop = tabBarBottom;
  const bodyHeight = Math.max(1, stackRect.top + stackRect.height - bodyTop);
  const nx = (cursor.x - stackRect.left) / Math.max(1, stackRect.width);
  const ny = (cursor.y - bodyTop) / bodyHeight;

  const clampedX = Math.max(0, Math.min(1, nx));
  const clampedY = Math.max(0, Math.min(1, ny));

  const dx = Math.min(clampedX, 1 - clampedX);
  const dy = Math.min(clampedY, 1 - clampedY);

  if (dx < EDGE_THRESHOLD && dx <= dy) {
    return { kind: "edge", edge: clampedX < 0.5 ? "left" : "right" };
  }
  if (dy < EDGE_THRESHOLD) {
    return { kind: "edge", edge: clampedY < 0.5 ? "top" : "bottom" };
  }
  return { kind: "center" };
}

export type OverlayRect = {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
};

/**
 * Translate a zone into inline-style percentages for the overlay element.
 * Values are in CSS percentage-of-parent units (0..100). The overlay is
 * positioned inside the body region (below the tab bar), so `top` is
 * measured from the body's top, not the TabStack's top.
 */
export function zoneToOverlayRect(zone: DropZone): OverlayRect | null {
  if (zone.kind === "reorder") return null;
  if (zone.kind === "center") {
    return { top: 0, left: 0, width: 100, height: 100 };
  }
  switch (zone.edge) {
    case "left":
      return { top: 0, left: 0, width: 50, height: 100 };
    case "right":
      return { top: 0, left: 50, width: 50, height: 100 };
    case "top":
      return { top: 0, left: 0, width: 100, height: 50 };
    case "bottom":
      return { top: 50, left: 0, width: 100, height: 50 };
  }
}
