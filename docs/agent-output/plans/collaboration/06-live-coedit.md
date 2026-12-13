# Phase 06 — Live co-editing

**Status:** planned **Depends on:** phase 01 (share-link schema extended with
`can_edit`). Dispatcher/replay refactor in `packages/events/` must land first
too — see below.

## Context

Phase 01 publishes a snapshot-based read-only share. Admins viewing a member
project via Phase 03 are also read-only. There is no path today for two people
to edit the same `project.files` at the same time.

This phase adds **live co-editing**, scoped to a session where the owner is
present. Owner closes the tab → session closes → DO flushes a `SourceMap` back
to D1 → nothing CRDT persists. That shape avoids the "two weeks of divergent
offline edits merge into interleaved soup" failure mode entirely, so **no merge
viewer is needed** and no long-lived CRDT state ever exists.

A single-stream history viewer (Phase 07) and admin live-presence dashboard
(Phase 08) build on this phase's `EditEvent` authorship plus the
`collab_session` discovery row.

## Decisions locked

- **Live-only sessions.** The `ProjectSession` Durable Object exists only while
  the owner's tab is open. On close it flushes the Y.Doc back to `project.files`
  and evicts.
- **Owner-gated extension** via `collab_allow_absent` per-project flag. OFF by
  default; ON keeps the DO warm after owner-tab-close for other peers.
- **No `y-monaco`.** Monaco is not bound to Y.Text directly. Edits flow through
  the existing `@week0/events` dispatcher. Yjs is a conflict resolver that lives
  below the dispatcher and is never user-visible.
- **Wire format = Y.Doc updates** over y-websocket, standard `y-protocols/sync`.
  `EditEvent`s on the dispatcher are a local projection of Y.Doc operations.
- **Writable share link** = Phase 01's `project_share` row with the new
  `can_edit` column flipped ON. The toggle UI lives in this phase, not in 01, so
  01 stays reviewable as planned.

## Schema

Extend Phase 01's `project_share`:

```ts
// packages/db/src/schema/project-share.ts — add column
can_edit: integer("can_edit", { mode: "boolean" }).notNull().default(false),
```

Extend `project`:

```ts
// packages/db/src/schema/projects.ts — add column
collab_allow_absent: integer("collab_allow_absent", { mode: "boolean" })
  .notNull().default(false),
```

New session-heartbeat table (lightweight presence, independent of the Yjs
transport — survives DO eviction and backs the `/settings/collab` list below):

```ts
// packages/db/src/schema/collab-session.ts
export const collabSession = sqliteTable(
  "collab_session",
  {
    projectId: text("project_id")
      .primaryKey()
      .references(() => project.id, { onDelete: "cascade" }),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    heartbeatAt: integer("heartbeat_at", { mode: "timestamp_ms" }).notNull(),
    peerCount: integer("peer_count").notNull().default(1),
  },
  (t) => [index("collab_session_heartbeat_idx").on(t.heartbeatAt)],
);
```

`ON DELETE CASCADE` from `project` → `user` sweeps rows during the
anonymous-cleanup cron without new code.

## EditEvent schema bump (`packages/events/`)

Bump `EVENT_SCHEMA_VERSION` 2 → 3. Add two optional fields to operation-level
events — absent on v2 recordings, absent on solo v3:

```ts
// packages/events/src/schema/edit.ts
export type EditEvent = {
  t: number;
  type: "edit";
  file: string;
  changes: MonacoChange[];
  authorId?: string; // stable per-session; undefined when solo
  remote?: boolean; // true when sourced from a peer's Y.Doc update
};
```

Same optional additions on `CursorEvent`, `SelectionEvent`, `FileCreateEvent`,
`FileDeleteEvent`, `FileRenameEvent`, `RunEvent`. `packages/events/src/codec.ts`
tolerates missing fields when decoding v2 (read as `undefined`); v3 encodes them
when present. No migration — the dispatcher log is session-scoped today.

`packages/events/src/dispatcher.ts` grows a `setDefaultAuthorId(id)` hook. The
YjsBridge sets it on session join so every locally-emitted event is stamped
automatically.

## Durable Object — `ProjectSession`

One instance per `projectId`. Binding `PROJECT_SESSION` on `web/wrangler.jsonc`
for all three envs, with a migration entry.

- `fetch(req)` — WebSocket upgrade. Authz:
  - Owner (`project.user_id === session.user.id`), or
  - Link editor (valid `project_share { slug, projectId, can_edit: true }`
    matches `?token=<slug>`).
- First connect: `Y.applyUpdate(ydoc, encode(SourceMap))` seeded from
  `project.files`. Build `Y.Map<path, Y.Text>` by iterating the map.
- Standard `y-protocols/sync` + `awareness` handlers. Hibernatable WebSockets
  (`state.acceptWebSocket(ws)`) — no CPU billed while idle.
- Heartbeat writes to `collab_session` table:
  - On first-peer-connect: insert row.
  - Every ~2 min while active + on peer join/leave: update `heartbeatAt`,
    `peerCount`.
  - On clean shutdown: delete row.
- Session end trigger: last-peer-disconnect **or** owner-tab-close when
  `project.collab_allow_absent = false`. On trigger, serialize Y.Doc →
  `SourceMap` → `updateUserProject(projectId, files)` (reusing the existing data
  path). Clear heartbeat row. Evict.
- DO SQLite buffers Y.Doc updates every N (say 50) updates during a session for
  mid-session crash recovery. Cleared on clean flush.

## Server fns + routes

`web/src/server/collab.ts`:

```ts
startPairSession({ projectId }): Promise<{ roomId: string; token: string }>
// Owner-only. Mints a short-lived room token to invite without exposing
// the durable project_share slug.

getProjectCollabSettings({ projectId }): Promise<{ allowAbsent: boolean }>
setProjectCollabSettings({ projectId, allowAbsent }): Promise<void>

listMyActiveShares(): Promise<ShareRow[]>              // feeds /settings/collab
listMyActiveSessions(): Promise<CollabSessionRow[]>    // ditto, joins collab_session
```

`web/src/routes/api/collab/$roomId.ts` — WebSocket upgrade; verifies the room
token (owner session) or the `?token=<slug>` (link editor against
`project_share`), then forwards to `PROJECT_SESSION.idForName(projectId)` stub.

## Client integration

- `packages/vfs-yjs/` — new workspace package. Exports
  `createYjsVFS(ydoc: Y.Doc): VFS` satisfying the existing `@week0/vfs`
  interface. Does not touch any other VFS semantics.
- `packages/editor/src/Collab/YjsBridge.ts` — new. Bidirectional translation,
  mounted when a `session` context is present:
  - Dispatcher subscriber: `EditEvent{remote: false}` → `Y.Text` delta, applied
    with `origin = "local"`.
  - `Y.Text` observer: `YTextEvent` → `MonacoChange[]` → dispatcher
    `emit(EditEvent{remote: true, authorId})` → Monaco
    `pushEditOperations(changes, source: "yjs")`.
  - Author map: on session join the DO hands over `{ yjsClientID → authorId }`;
    the observer uses `transaction.origin`'s clientID to stamp events.
- `packages/editor/src/CodeEditor/Monaco.tsx` — extend the existing
  `onDidChangeModelContent` interceptor to look at edit source. Edits with
  `source === "yjs"` emit `EditEvent{remote: true}` but skip the yjs-bridge
  subscriber on the way back out so remote edits don't echo back into Y.Doc.
- `packages/editor/src/Variants/CodeRunner/CodeEditorPane.tsx` — mounts
  `YjsBridge` when the `useSession()` context is present; otherwise no-op (solo
  users pay no cost).

## `/settings/collab` + profile dropdown

New route showing the current user's share links + active sessions, with
revoke + toggle actions. Pure HTTP queries on `project_share` +
`collab_session`.

- `web/src/routes/settings/collab.tsx` — two tables:
  1. **Share links** — all `project_share` rows. Columns: project title, lesson,
     slug, `can_edit` toggle, created, last session seen (from
     `collab_session.heartbeatAt`). Row actions: toggle `can_edit`, copy URL,
     unpublish (delete row).
  2. **Live sessions** — active rows from `listMyActiveSessions`. Columns:
     project, peer count, started at. Row action: open project (resumes seat) or
     force-end (delete `collab_session` row
     - call DO stub `/end`).
- `web/src/components/TopBar/TopBar.tsx` — add **Active collaborations** entry
  to the profile dropdown pointing at `/settings/collab`.

Admin jump-in flow (surfaces in Phase 05 later, but the mint endpoint lives
here):

- `web/src/routes/api/collab/admin-join.ts` — admin-only. Verifies the caller is
  an admin on the target member's team (reuses Phase 03 auth helper), looks up
  or spins the member's project session, mints an admin seat token, 302s to the
  lesson route with `?collabRoom=<id>&adminToken=<t>`. Admin's awareness record
  is flagged `role: "admin"` so other peers see a distinct cursor.

## Share dialog extension

Edit Phase 01's `web/src/components/ShareDialog/ShareDialog.tsx` to add, below
the existing publish/update/unpublish controls:

- **Allow edits** checkbox bound to `project_share.can_edit`. When ON, displays
  a warning:
  > _Anyone with this link can edit your files. Share only with people you want
  > editing your project._
- **Start pair session** button (owner-only; present regardless of share state).
  Calls `startPairSession`, copies `roomId`-tokenized URL, closes the dialog.

New `web/src/components/ProjectSettings/CollabSettingsModal.tsx` for the
`collab_allow_absent` toggle, opened from `ProjectArchiveMenu`:

- Single toggle: _"Allow edits when I don't have it open."_ Default OFF. ON
  warns:
  > _With this on, other peers can keep editing after you close the tab. On
  > reconnect, if your local edits and the room have diverged, you'll be asked
  > to pick one version._
- No three-way diff viewer. Pick-one prompt handled in the YjsBridge reconnect
  path.

## Files

- Create `packages/vfs-yjs/{package.json,src/index.ts}`.
- Create `packages/editor/src/Collab/YjsBridge.ts`.
- Edit `packages/editor/src/CodeEditor/Monaco.tsx` — edit-source handling for
  `source: "yjs"`.
- Edit `packages/editor/src/Variants/CodeRunner/CodeEditorPane.tsx` — mount
  `YjsBridge` when session context present.
- Edit `packages/events/src/schema/{edit,files,run}.ts` — add `authorId?`,
  `remote?`. Bump `EVENT_SCHEMA_VERSION` in `schema/index.ts`.
- Edit `packages/events/src/codec.ts` — tolerate missing fields for v2.
- Edit `packages/events/src/dispatcher.ts` — `setDefaultAuthorId`.
- Create `packages/db/src/schema/collab-session.ts`.
- Edit `packages/db/src/schema/project-share.ts` — `can_edit` column.
- Edit `packages/db/src/schema/projects.ts` — `collab_allow_absent` column.
- Create `packages/db/src/data/collab.ts` — list helpers + heartbeat CRUD.
- Create `web/src/do/ProjectSession.ts`.
- Create `web/src/routes/api/collab/$roomId.ts`.
- Create `web/src/routes/api/collab/admin-join.ts`.
- Create `web/src/server/collab.ts`.
- Create `web/src/routes/settings/collab.tsx`.
- Edit `web/src/components/TopBar/TopBar.tsx` — profile-dropdown entry.
- Edit `web/src/components/ShareDialog/ShareDialog.tsx` — `can_edit` toggle +
  **Start pair session**.
- Create `web/src/components/ProjectSettings/CollabSettingsModal.tsx`.
- Edit `web/wrangler.jsonc` — `PROJECT_SESSION` DO binding + migration entry,
  all 3 envs.
- `pnpm --filter week0-web db:generate` emits
  `web/drizzle/XXXX_collab_session.sql` + the `project_share` / `project`
  alterations.

## Verification

1. `pnpm --filter week0-web typecheck` — clean.
2. `pnpm --filter @week0/events test` — v2 recordings decode and replay
   unchanged; v3 round-trips `authorId` + `remote`.
3. `pnpm --filter week0-web test:e2e` — new spec `collab-live.spec.ts`:
   - Two Playwright contexts. Owner A opens a lesson, publishes a share with
     `can_edit = true`, B joins via URL. Both type into the same file
     concurrently. Assert merged text; assert both dispatchers' snapshots
     interleave `EditEvent`s with correct `authorId`s.
   - `ReplayEngine` replays A's dispatcher snapshot and produces the identical
     final `SourceMap` — co-editing didn't break recording.
   - A closes tab with `collab_allow_absent = false`. B's editor flips read-only
     with a "Session ended" banner within 3 s. A reopens → saved `project.files`
     matches the last Y.Doc state B saw.
   - A toggles `can_edit` OFF while B is connected → B's editor downgrades to
     read-only live; toggling back ON re-enables writes.
4. Manual: solo-offline open of a lesson that has no share — no WebSocket
   attempt is made (verify via DevTools network panel). Editor works exactly as
   today.
5. Manual: `/settings/collab` lists the share + live session; clicking unpublish
   removes the share and (if live) force-ends the session.
6. CF dashboard: after all peers disconnect, `PROJECT_SESSION` DO reports zero
   active CPU — hibernation kicked in.

## Open questions deferred to review

1. **Anon writers on a shared link** — do link editors need to have an account
   (anon is fine, they already get a user row), or truly anyone-with-link?
   Current default: anon-required. Sane per the existing anonymous-user story;
   revisit if a team pushes back.
2. **Pair-session invite URL shape** — this plan reuses the Phase 01 share slug
   for persistent writable sessions and mints a room token for ephemeral ones.
   If you'd rather every live session use a separate short-lived URL (never the
   durable share slug), +0.5 day.

## Out of scope — deferred

- Presence cursors + awareness UI (name chips, remote cursor colors). Phase 08
  adds the authorship plumbing; a lightweight cursor overlay is a one-day
  follow-up.
- Persistent cross-session edit history (Phase 07 builds the viewer; durable
  storage is the optional "Phase 09 History durability").
- Audio / voice / video.
- Any multi-player interaction outside the editor (quiz co-answer, shared Run
  output, etc.).
- Replacing solo persistence with Yjs/IndexedDB.
