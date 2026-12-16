/** The single JS object the visualizer renders from. Config is static
 *  per lesson (field dimensions, obstacles, goals); state is the live
 *  product of reducing a stream of channel events out of the Rust
 *  intrinsic. Both halves live here so `@week0/practice-field` is the
 *  one place downstream code reaches for "what is on the field right
 *  now". */
export type PracticeFieldConfig = {
  tilesWide: number;
  tilesTall: number;
  /** Pixel size of one tile at the lesson's design zoom. The canvas
   *  renders using CSS container queries, so this is only a hint for
   *  the renderer's internal coordinate math, not the DOM size. */
  tilePx: number;
  goals: ReadonlyArray<{
    id: number;
    x: number;
    y: number;
    w: number;
    h: number;
  }>;
};

/** Ordinal ordering matches `dev.week0.practice.RobotType`:
 *  `Pusher = 0`, `Arm = 1`. Rust emits the ordinal as `u8` on the
 *  channel; `applyEvent` maps it back to the string type here. */
export const ROBOT_TYPES = ["pusher", "arm"] as const;
export type RobotType = (typeof ROBOT_TYPES)[number];

export type Robot = {
  id: number;
  type: RobotType;
  /** Field-space tile units (not pixels). */
  x: number;
  y: number;
  /** Radians, 0 = +x. */
  heading: number;
};

export type PracticeFieldState = {
  /** Bumped on every applied event. Lets Solid memos re-run on
   *  structural identity rather than deep comparing the robots array. */
  tick: number;
  robots: ReadonlyArray<Robot>;
};

export type PracticeFieldSnapshot = {
  config: PracticeFieldConfig;
  state: PracticeFieldState;
};

export const DEFAULT_CONFIG: PracticeFieldConfig = {
  tilesWide: 5,
  tilesTall: 5,
  tilePx: 128,
  goals: [],
};

export function emptySnapshot(
  config: PracticeFieldConfig = DEFAULT_CONFIG,
): PracticeFieldSnapshot {
  return { config, state: { tick: 0, robots: [] } };
}
