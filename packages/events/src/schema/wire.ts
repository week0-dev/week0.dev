/** Wire-variant snapshot. Fires once per user-initiated circuit edit
 *  during capture; on replay, the sink is called with `circuit` and
 *  replaces the canvas state verbatim — no auto-routing, no
 *  recomputation. Kept as a string (produced by the hardware package's
 *  `toJSON(circuit)`) so this schema has no runtime dependency on the
 *  hardware types. */
export type WireSetCircuitEvent = {
  t: number;
  type: "wire:set-circuit";
  circuit: string;
};

/** Wire-variant camera. Carries a world-space axis-aligned rectangle
 *  (`{ x, y, w, h }`, same shape as `Camera` in @week0/hardware,
 *  which maps 1:1 onto an SVG `viewBox`). SVG's default
 *  `preserveAspectRatio` letterboxes this rect into whatever viewport
 *  the student has, so the author's view fits on any form factor
 *  without re-recording. */
export type WireSetViewEvent = {
  t: number;
  type: "wire:set-view";
  view: { x: number; y: number; w: number; h: number };
};
