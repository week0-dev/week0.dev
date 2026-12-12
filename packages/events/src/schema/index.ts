export const EVENT_SCHEMA_VERSION = 2;

export * from "./monaco";
export * from "./init";
export * from "./edit";
export * from "./files";
export * from "./run";
export * from "./highlight";
export * from "./auto-pause";
export * from "./wire";

import type { InitEvent } from "./init";
import type { EditEvent, CursorEvent, SelectionEvent } from "./edit";
import type {
  ActiveFileEvent,
  FileCreateEvent,
  FileDeleteEvent,
  FileRenameEvent,
} from "./files";
import type { RunEvent, FormatEvent, MarkerEvent } from "./run";
import type { HighlightEvent, HighlightClearEvent } from "./highlight";
import type { AutoPauseEvent } from "./auto-pause";
import type { WireSetCircuitEvent, WireSetViewEvent } from "./wire";

export type ReplayEvent =
  | InitEvent
  | EditEvent
  | CursorEvent
  | SelectionEvent
  | ActiveFileEvent
  | FileCreateEvent
  | FileDeleteEvent
  | FileRenameEvent
  | RunEvent
  | FormatEvent
  | MarkerEvent
  | HighlightEvent
  | HighlightClearEvent
  | AutoPauseEvent
  | WireSetCircuitEvent
  | WireSetViewEvent;

export type ReplayEventType = ReplayEvent["type"];

export const KNOWN_EVENT_TYPES: ReadonlySet<ReplayEventType> = new Set([
  "init",
  "edit",
  "cursor",
  "selection",
  "active-file",
  "file-create",
  "file-delete",
  "file-rename",
  "run",
  "format",
  "marker",
  "highlight",
  "highlight-clear",
  "auto-pause",
  "wire:set-circuit",
  "wire:set-view",
]);
