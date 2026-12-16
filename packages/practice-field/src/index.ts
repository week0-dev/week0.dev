/// <reference path="./env.d.ts" />

export { PracticeField, type PracticeFieldProps } from "./PracticeField";
export { default as tileFieldUrl } from "@week0/assets/tile-field.svg?url";

export {
  DEFAULT_CONFIG,
  ROBOT_TYPES,
  emptySnapshot,
  type PracticeFieldConfig,
  type PracticeFieldSnapshot,
  type PracticeFieldState,
  type Robot,
  type RobotType,
} from "./types";
export {
  applyEvent,
  robotTypeFromOrdinal,
  type PracticeFieldEvent,
} from "./events";
export { createPracticeFieldStore, type PracticeFieldStore } from "./store";
