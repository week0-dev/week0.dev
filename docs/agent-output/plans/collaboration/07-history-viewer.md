# Phase 07 — Single-stream history viewer

**Status:** planned — **blocked on** the pending `packages/events/engine.ts`
seek-rework. Re-plan after that API stabilizes.

**Depends on:** phase 06 (adds `authorId` / `remote` to `EditEvent`).

## Context

`@week0/events` already records a session as a stream of `ReplayEvent`s and
replays them deterministically through `ReplayEngine`

- `FileSink`. That infrastructure was built for lesson recordings (playback +
  audio-synced scrubbing), not for user-facing session history.

With Phase 06's `authorId` stamping, the same dispatcher stream also represents
**co-editing history** — remote edits are indistinguishable from local edits
apart from the `authorId` field.

This phase ships a user-facing viewer on top: scrub your session timeline, see
each author's ticks, reconstruct the project state at any timestamp via a
read-only Monaco pane. One component surface, three contexts: solo-offline,
solo-online, live co-edit.

## Decisions locked

- **Single interleaved stream** — one timeline, authors differentiated by tick
  color. No multi-track / side-by-side diff; if demand materializes,
  `TimelineStrip` can be parameterized later.
- **Session-scoped only (v1)** — history lives in `EventDispatcher.snapshot()`
  for the duration of the open tab. Close tab → history gone. A later "History
  durability" phase can persist to D1 or R2, feeding admin replay in Phase
  03/05.
- **Headless primitives in `@week0/ui`**; Solid composition in `@week0/editor`.
  Matches the "`packages/ui` is headless" rule in CLAUDE.md.
- **Replay driver is the existing `ReplayEngine`** — no new reconstruction code.
  The viewer owns its own `FileSink` and seeks against it as the scrubber moves.
- **Opens from `ProjectArchiveMenu`** with a new "History" entry and the
  keyboard shortcut `Cmd/Ctrl+Shift+H`.

## Blocker — event-engine seek rework

Current `packages/events/engine.ts` exposes forward replay with snapshot-backed
backward seeks via `resolveSeek`. That's _adequate_ for this viewer, but the
Phase 06 user flagged the seek path is being reworked anyway. 07 should wait for
the new API to land and pin against it, rather than build against `resolveSeek`
and absorb a refactor.

**Entry criterion for starting 07:** `ReplayEngine.seekTo(t)` (or the
replacement) is stable, documented, and has snapshot-backed O(1) backward seek
for large sessions (&gt; 10k events). If the rework stalls, revisit: building
against current `resolveSeek` costs one refactor pass but unblocks user value.

## Components

### `TimelineStrip` (Solid)

Horizontal track, left-to-right time axis, one tick per non-tooling event
(`edit`, `file-create`, `file-delete`, `file-rename`, `cursor` optional via
setting). Ticks colored by `authorId`:

- `undefined` authorId → "you" tick color (`text-accent-primary`).
- Each distinct `authorId` → a stable palette-role color. Palette assignment is
  deterministic (hash `authorId` → palette index) so reopening the viewer
  renders the same color per author.

Virtualized when event count &gt; 5k. Hover tick → chip shows `authorId` +
relative time + event type.

### `HistoryScrubber` (Solid)

Signal: `{ timestamp: number; isScrubbing: boolean }`. Keyboard: `←` `→` step by
one event, `shift-←` / `shift-→` jump 10, `space` play / pause, `home` / `end`
jump to bounds. Click-and-drag on the strip for pixel-granular seek.

### `HistoryViewport`

Read-only Monaco bound to a fresh `FileSink`. Owns its own `ReplayEngine`
instance driven by the scrubber signal. The viewport tab bar is synced to the
main editor's tab set; switching tabs in the viewport is viewer-local (doesn't
change what the live editor is on).

On live sessions, the viewport _does not_ include unseen peer edits — it replays
only events the local dispatcher has observed. In a co-editing session that
means it shows the complete merged history (both authors' edits appear via the
Y.Doc observer → dispatcher pipeline added in Phase 06).

### Headless primitives (`@week0/ui`)

- `packages/ui/src/HistoryViewer/Track.tsx` — layout + a11y, no colors.
- `packages/ui/src/HistoryViewer/Tick.tsx` — a single tick, props include
  `color`, `tooltip`, `onHover`, `onClick`.
- `packages/ui/src/HistoryViewer/Playhead.tsx` — the draggable scrubber element.

## Server impact

None in v1. The dispatcher is client-local; nothing is persisted. The
`project_history` table + R2 blob flush for durable history remain out of scope
(see "Out of scope" below).

## Replay-engine integration

Reuse `ReplayEngine`'s constructor pattern:

```ts
// packages/editor/src/HistoryViewer/useHistoryReplay.ts
export function useHistoryReplay() {
  const dispatcher = useReplayDispatcher();
  const sink = new PlainFileSink();
  const engine = new ReplayEngine({
    events: dispatcher.snapshot(),
    sink,
    clock: new ManualClock(),
    recordingDispatcher: dispatcher, // pause while seeking so we don't re-record
    snapshotOptions: { everyNEvents: 500 },
  });
  // Scrubber drives ManualClock.setTime → engine seeks → sink updates
  // → Monaco re-reads sink content for the active file.
  return { engine, sink };
}
```

The `recordingDispatcher` pause parameter already exists in
`ReplayEngineOptions` (`packages/events/src/engine.ts:22`) — no new hook needed.

## Files

- Create `packages/ui/src/HistoryViewer/{Track,Tick,Playhead}.tsx`.
- Create
  `packages/editor/src/HistoryViewer/{TimelineStrip,HistoryScrubber,HistoryViewport,useHistoryReplay}.tsx`.
- Create `packages/editor/src/HistoryViewer/index.ts`.
- Edit `web/src/components/ProjectArchiveMenu/*` — add "History" entry; wire
  `Cmd/Ctrl+Shift+H` via the existing keybinding dispatcher.
- i18n: add message IDs for the History menu entry, tick tooltip, "You can't
  edit while scrubbing" banner, author-chip hover.

## Verification

1. `pnpm --filter week0-web typecheck` — clean.
2. `pnpm --filter week0-web test` — unit test `TimelineStrip` virtualization at
   5k and 20k synthetic events. Render budget: &lt; 16 ms frame at 20k.
3. Manual:
   - Open a lesson solo, type for 30 s with a few file creates / renames mixed
     in. Open History (Cmd/Ctrl+Shift+H). Scrub to the start → viewport shows
     the starter files. Scrub forward → text accumulates in real time.
   - In a Phase 06 live session, both A and B type. A opens History. The
     timeline shows two author colors. Hover a B-authored tick → chip identifies
     B.
   - Replay a v2 recording (pre-authorship) in the viewer — events render with
     no author chip (gracefully missing), replay still produces correct state.
4. Keyboard: `space` plays forward from scrubber position; `home` / `end` jump
   to bounds; `shift-arrow` jumps 10 events.

## Out of scope — deferred

- **Durable history** across sessions. Would need DO flush to `project_history`
  table or R2 blob keyed by `(projectId, sessionId)`. Called out as a potential
  sibling phase if admin-replay use cases crystallize.
- **Multi-track** (one row per author, parallel timelines).
- **Comment / annotation** on ticks ("this is where I introduced the bug").
- **Export** a session as a shareable recording (that's the lesson recording
  flow — separate surface).
- **Diff view** between two timestamps.
