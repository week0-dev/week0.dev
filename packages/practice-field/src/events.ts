// Discriminated union mirroring the `learnrobotics:runtime/practice-field`
// WIT interface. Each variant is the typed form of one channel function;
// `applyEvent` reduces a stream of them into a `PracticeFieldSnapshot`.

import {
  ROBOT_TYPES,
  type PracticeFieldSnapshot,
  type Robot,
  type RobotType,
} from "./types";

export type PracticeFieldEvent =
  | {
      kind: "robot-spawned";
      id: number;
      type: RobotType;
      x: number;
      y: number;
    }
  | {
      kind: "robot-moved";
      id: number;
      x: number;
      y: number;
      heading: number;
    };

/** Convert an ordinal from the Rust side (matches
 *  `dev.week0.practice.RobotType`) into our string type. Out-of-range
 *  ordinals fall back to the first type - Java has no way to recover
 *  from that, and producing a snapshot that renders beats dropping
 *  the event silently. */
export function robotTypeFromOrdinal(ordinal: number): RobotType {
  return ROBOT_TYPES[ordinal] ?? ROBOT_TYPES[0];
}

export function applyEvent(
  snapshot: PracticeFieldSnapshot,
  event: PracticeFieldEvent,
): PracticeFieldSnapshot {
  if (event.kind === "robot-spawned") {
    const robot: Robot = {
      id: event.id,
      type: event.type,
      x: event.x,
      y: event.y,
      heading: 0,
    };
    return {
      config: snapshot.config,
      state: {
        tick: snapshot.state.tick + 1,
        robots: [...snapshot.state.robots, robot],
      },
    };
  }
  // robot-moved: rewrite the matching id; drop silently if unknown
  // (Rust only emits moved after a successful lookup, so the only way
  // to hit this branch is a store that wasn't reset between runs).
  const robots = snapshot.state.robots.map((r) =>
    r.id === event.id
      ? { ...r, x: event.x, y: event.y, heading: event.heading }
      : r,
  );
  return {
    config: snapshot.config,
    state: { tick: snapshot.state.tick + 1, robots },
  };
}
