import type { Clock } from "./clock";
import type { Disposer, EventDispatcher } from "./dispatcher";
import type { ReplayEvent } from "./schema";
import {
  applyEventToSink,
  buildSnapshots,
  buildWireIndex,
  latestWireBefore,
  resolveSeek,
  type FileSink,
  type Snapshot,
  type BuildSnapshotsOptions,
  type WireIndex,
  type WireSink,
} from "./snapshots";

export type ReplayEngineOptions = {
  events: readonly ReplayEvent[];
  sink: FileSink;
  clock: Clock;
  /** Optional recording dispatcher that must be paused while the engine
   * applies events — prevents bind-recorder from re-capturing replayed edits. */
  recordingDispatcher?: Pick<EventDispatcher, "pause" | "resume" | "isPaused">;
  /** Optional overlay hook — fires on highlight events as the engine seeks. */
  onHighlight?: (event: Extract<ReplayEvent, { type: "highlight" }>) => void;
  /** Fires on highlight-clear events. */
  onHighlightClear?: (
    event: Extract<ReplayEvent, { type: "highlight-clear" }>,
  ) => void;
  /** Optional sink for wire-variant replays. When provided, every seek
   *  looks up the latest `wire:set-circuit` and `wire:set-view` events
   *  with `t <= clock.now()` and calls the matching sink method (only
   *  when the result differs from the previous tick's — no spam on the
   *  60 Hz clock). */
  wireSink?: WireSink;
  snapshotOptions?: BuildSnapshotsOptions;
};

export type PauseReason = "auto-pause" | "manual" | "end";

/**
 * Clock-decoupled replay engine. Subscribes to a Clock and applies events
 * forward through a FileSink. Snapshots short-circuit long backward jumps.
 */
export class ReplayEngine {
  private readonly events: readonly ReplayEvent[];
  private readonly snapshots: Snapshot[];
  private sink: FileSink;
  private readonly clock: Clock;
  private readonly recordingDispatcher?: ReplayEngineOptions["recordingDispatcher"];
  private readonly onHighlight?: ReplayEngineOptions["onHighlight"];
  private readonly onHighlightClear?: ReplayEngineOptions["onHighlightClear"];
  private readonly wireSink?: WireSink;
  private readonly wireIndex: WireIndex;

  /** Last wire event dispatched to the sink, by kind. Compared by
   *  reference on each seek so a steady-state tick after the author
   *  stops editing doesn't spam the sink. */
  private lastWireCircuit: WireIndex["circuits"][number] | null = null;
  private lastWireView: WireIndex["views"][number] | null = null;

  private currentIndex = -1;
  private paused = false;
  private pauseReason: PauseReason | null = null;
  /** True during a `swapSink` catch-up seek. Lets the seek loop skip
   *  the `triggerAutoPause` side effect for `auto-pause` events the
   *  engine has already advanced past — if the student clicked
   *  Continue and the ReplayEditorPane later unmounts + remounts, the
   *  re-seek would otherwise re-trigger the auto-pause state. */
  private silentCatchUp = false;
  private clockUnsub: Disposer | null = null;
  private pauseCbs = new Set<
    (paused: boolean, reason: PauseReason | null) => void
  >();
  private endCbs = new Set<() => void>();
  private endFired = false;
  private pendingAutoPauseResume: "edit" | "button" | null = null;

  constructor(opts: ReplayEngineOptions) {
    this.events = opts.events;
    this.sink = opts.sink;
    this.clock = opts.clock;
    this.recordingDispatcher = opts.recordingDispatcher;
    this.onHighlight = opts.onHighlight;
    this.onHighlightClear = opts.onHighlightClear;
    this.wireSink = opts.wireSink;
    this.wireIndex = buildWireIndex(opts.events);
    this.snapshots = buildSnapshots(opts.events, opts.snapshotOptions);
    // Apply init immediately so the sink has valid state before the first seek.
    if (opts.events.length > 0 && opts.events[0].type === "init") {
      this.withRecordingPaused(() => {
        applyEventToSink(this.sink, this.events[0]);
      });
      this.currentIndex = 0;
    }
    this.clockUnsub = this.clock.subscribe((t) => this.onClockTick(t));
  }

  /** Total duration of the recording (t of the last event). */
  durationMs(): number {
    if (this.events.length === 0) return 0;
    return this.events[this.events.length - 1].t;
  }

  currentMs(): number {
    if (this.currentIndex < 0) return 0;
    return this.events[this.currentIndex].t;
  }

  isPaused(): boolean {
    return this.paused;
  }

  autoPauseResumeOn(): "edit" | "button" | null {
    return this.pendingAutoPauseResume;
  }

  onPauseChange(
    fn: (paused: boolean, reason: PauseReason | null) => void,
  ): Disposer {
    this.pauseCbs.add(fn);
    return () => {
      this.pauseCbs.delete(fn);
    };
  }

  onEnd(fn: () => void): Disposer {
    this.endCbs.add(fn);
    return () => {
      this.endCbs.delete(fn);
    };
  }

  /** Same as `seek`, but suppresses auto-pause triggers in the apply range.
   *  Use for user-initiated seeks: scrubbing past a pause marker is an
   *  explicit intent to skip it, not a signal to re-pause. Natural
   *  clock-tick advancement still uses plain `seek()` so organic playback
   *  honors auto-pause events. */
  seekSilent(targetMs: number): void {
    const prev = this.silentCatchUp;
    this.silentCatchUp = true;
    try {
      this.seek(targetMs);
    } finally {
      this.silentCatchUp = prev;
    }
  }

  /** Seek to the given target time. Applies forward or snapshot-restores
   * backward as needed. Stops at any `auto-pause` event in the apply range. */
  seek(targetMs: number): void {
    if (this.events.length === 0) {
      console.log("[replay-engine] seek: no events, skipping", { targetMs });
      return;
    }
    const plan = resolveSeek(
      this.events,
      this.snapshots,
      this.currentIndex,
      targetMs,
    );
    // Only log "interesting" seeks: restores (= backward or snapshot
    // jumps) or large forward applies. Normal clock ticks apply 0–few
    // events and would spam the console at 60 Hz.
    const isLargeApply =
      plan.applyRange !== null &&
      plan.applyRange.to - plan.applyRange.from > 10;
    if (plan.restore || isLargeApply) {
      console.log("[replay-engine] seek", {
        targetMs,
        fromIndex: this.currentIndex,
        restore: plan.restore
          ? plan.restore.kind === "init"
            ? { kind: "init" }
            : {
                kind: "snapshot",
                eventIndex: plan.restore.snapshot.eventIndex,
                fileCount: Object.keys(plan.restore.snapshot.files).length,
              }
          : null,
        applyRange: plan.applyRange ?? null,
        silentCatchUp: this.silentCatchUp,
        sinkKind: this.sink.constructor.name,
      });
    }
    this.withRecordingPaused(() => {
      if (plan.restore) {
        if (plan.restore.kind === "init") {
          applyEventToSink(this.sink, plan.restore.init);
          this.currentIndex = 0;
        } else {
          const snap = plan.restore.snapshot;
          this.sink.replaceAllFiles(snap.files, snap.activeFile);
          this.currentIndex = snap.eventIndex;
        }
      }
      if (plan.applyRange) {
        // Defer highlights so only the last one in a catch-up range fires —
        // earlier ones would be overwritten by it on screen anyway. Filter
        // out any whose active window has already elapsed by the time we
        // flush, and adjust the fired duration to the remaining window so
        // the overlay's wall-clock timer matches the audio timeline.
        let pendingHighlight: Extract<
          ReplayEvent,
          { type: "highlight" }
        > | null = null;
        const flushPending = () => {
          if (!pendingHighlight || !this.onHighlight) {
            pendingHighlight = null;
            return;
          }
          const e = pendingHighlight;
          pendingHighlight = null;
          const dur = e.durationMs ?? 2500;
          const remaining = e.t + dur - this.clock.now();
          if (remaining > 0) {
            this.onHighlight({ ...e, durationMs: remaining });
          }
        };

        for (let i = plan.applyRange.from; i <= plan.applyRange.to; i++) {
          const e = this.events[i];
          if (e.type === "highlight") {
            pendingHighlight = e;
            this.currentIndex = i;
            continue;
          }
          if (e.type === "highlight-clear") {
            pendingHighlight = null;
            this.onHighlightClear?.(e);
            this.currentIndex = i;
            continue;
          }
          if (e.type === "auto-pause") {
            flushPending();
            this.currentIndex = i;
            console.log("[replay-engine] auto-pause event reached", {
              index: i,
              t: e.t,
              resumeOn: e.resumeOn ?? "button",
              silentCatchUp: this.silentCatchUp,
              clockNow: this.clock.now(),
            });
            if (!this.silentCatchUp) {
              this.triggerAutoPause(e.resumeOn ?? "button");
              return;
            }
            // Silent catch-up: just pass over the event. The student
            // already handled this pause (hit Continue); we're only
            // reconstructing sink state, not re-driving the UI flow.
            continue;
          }
          applyEventToSink(this.sink, e);
          this.currentIndex = i;
        }
        flushPending();
      }
    });
    // Wire-sink dispatch is a pure state lookup: find the latest event
    // of each kind with `t <= targetMs` and push to the sink if it's a
    // new one (identity-compared). No snapshot tape to replay — snapshots
    // ARE the events. No auto-routing or auto-placement runs on the
    // student side.
    if (this.wireSink) {
      const c = latestWireBefore(this.wireIndex.circuits, targetMs);
      if (c && c !== this.lastWireCircuit) {
        this.lastWireCircuit = c;
        this.wireSink.setCircuit(c.circuit);
      }
      const v = latestWireBefore(this.wireIndex.views, targetMs);
      if (v && v !== this.lastWireView) {
        this.lastWireView = v;
        this.wireSink.setView(v.view);
      }
    }
    // End-of-stream detection
    if (
      this.currentIndex === this.events.length - 1 &&
      targetMs >= this.durationMs() &&
      !this.endFired
    ) {
      this.endFired = true;
      for (const cb of this.endCbs) cb();
    }
  }

  /** Clear an auto-pause and continue. Host is responsible for resuming the
   * clock separately — the engine only clears the pause flag and
   * acknowledges forward motion from the current index. */
  resume(): void {
    this.paused = false;
    this.pauseReason = null;
    this.pendingAutoPauseResume = null;
    this.notifyPause();
    // Nudge forward by one tick so the auto-pause event itself is consumed.
    if (this.currentIndex < this.events.length - 1) {
      this.currentIndex = this.currentIndex; // auto-pause already at currentIndex; next seek will advance past it
    }
  }

  pause(): void {
    this.paused = true;
    this.pauseReason = "manual";
    this.notifyPause();
  }

  stop(): void {
    this.clockUnsub?.();
    this.clockUnsub = null;
    this.pauseCbs.clear();
    this.endCbs.clear();
  }

  /**
   * Replace the FileSink and re-apply every event from t=0 up to the current
   * clock position into the new sink. Used by hosts that start audio-only
   * (NullFileSink) and later attach an editor: the engine stays live, the
   * new sink catches up to current state in one synchronous pass.
   *
   * Callers must own flushing any UI state tied to the old sink before
   * swapping — this method only rewires the engine side.
   */
  swapSink(newSink: FileSink): void {
    this.sink = newSink;
    this.currentIndex = -1;
    // Re-init so the new sink has valid starting files before catch-up.
    if (this.events.length > 0 && this.events[0].type === "init") {
      this.withRecordingPaused(() => {
        applyEventToSink(this.sink, this.events[0]);
      });
      this.currentIndex = 0;
    }
    // Catch up to the clock. `seek` applies forward from `currentIndex` to
    // the target, so the new sink reconstructs the exact state the old
    // sink was in when it was detached. Silent-mode so any auto-pauses
    // the student already resumed past don't re-trigger the UI pause.
    this.silentCatchUp = true;
    try {
      this.seek(this.clock.now());
    } finally {
      this.silentCatchUp = false;
    }
  }

  private onClockTick(t: number): void {
    if (this.paused) return;
    this.seek(t);
  }

  private triggerAutoPause(resumeOn: "edit" | "button"): void {
    this.paused = true;
    this.pauseReason = "auto-pause";
    this.pendingAutoPauseResume = resumeOn;
    console.log("[replay-engine] triggerAutoPause fired", {
      resumeOn,
      currentIndex: this.currentIndex,
      pauseCbCount: this.pauseCbs.size,
    });
    this.notifyPause();
  }

  private notifyPause(): void {
    for (const cb of this.pauseCbs) cb(this.paused, this.pauseReason);
  }

  private withRecordingPaused<T>(fn: () => T): T {
    const d = this.recordingDispatcher;
    if (!d) return fn();
    const wasPaused = d.isPaused();
    if (!wasPaused) d.pause();
    try {
      return fn();
    } finally {
      if (!wasPaused) d.resume();
    }
  }
}
