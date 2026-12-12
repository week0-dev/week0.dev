export type HighlightEvent = {
  t: number;
  type: "highlight";
  target: string;
  durationMs?: number;
};

export type HighlightClearEvent = {
  t: number;
  type: "highlight-clear";
  /** Optional: clear only highlights whose target matches. When omitted,
   * clears every active highlight. */
  target?: string;
};
