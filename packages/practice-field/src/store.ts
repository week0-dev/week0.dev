// Main-thread store that reduces a stream of `PracticeFieldEvent`s
// into a `PracticeFieldSnapshot`. Headless: knows nothing about the
// execution worker - the caller subscribes to worker events, filters
// on `subsystem === "practice-field"`, and calls `ingest`.

import { createSignal, type Accessor } from "solid-js";
import { applyEvent, type PracticeFieldEvent } from "./events";
import {
  DEFAULT_CONFIG,
  emptySnapshot,
  type PracticeFieldConfig,
  type PracticeFieldSnapshot,
} from "./types";

export type PracticeFieldStore = {
  /** Live snapshot signal. Re-emits on every applied event (the
   *  state's `tick` field makes equality cheap). */
  snapshot: Accessor<PracticeFieldSnapshot>;
  /** Apply one channel event. */
  ingest(event: PracticeFieldEvent): void;
  /** Subscribe to a specific event kind. Returns an unsubscribe fn. */
  on<K extends PracticeFieldEvent["kind"]>(
    kind: K,
    handler: (event: Extract<PracticeFieldEvent, { kind: K }>) => void,
  ): () => void;
  /** Clear the field back to the initial snapshot. Called by the
   *  lesson/variant when a fresh run begins - the Rust side does the
   *  same at its end of the pipe. */
  reset(nextConfig?: PracticeFieldConfig): void;
};

export function createPracticeFieldStore(
  initialConfig: PracticeFieldConfig = DEFAULT_CONFIG,
): PracticeFieldStore {
  const [snapshot, setSnapshot] = createSignal(emptySnapshot(initialConfig));

  type Handler<K extends PracticeFieldEvent["kind"]> = (
    event: Extract<PracticeFieldEvent, { kind: K }>,
  ) => void;
  const handlers: {
    [K in PracticeFieldEvent["kind"]]: Set<Handler<K>>;
  } = {
    "robot-spawned": new Set(),
    "robot-moved": new Set(),
  };

  return {
    snapshot,
    ingest(event) {
      setSnapshot((prev) => applyEvent(prev, event));
      // Fan-out to per-kind listeners after the signal has updated so
      // listeners see consistent `snapshot()` values if they read it.
      // The `as never` narrows the handler's event type back to the
      // one we dispatched on - safe because the switch keyed on
      // `event.kind`.
      for (const handler of handlers[event.kind]) {
        (handler as (e: PracticeFieldEvent) => void)(event);
      }
    },
    on(kind, handler) {
      const set = handlers[kind] as Set<typeof handler>;
      set.add(handler);
      return () => set.delete(handler);
    },
    reset(nextConfig) {
      setSnapshot(emptySnapshot(nextConfig ?? snapshot().config));
    },
  };
}
