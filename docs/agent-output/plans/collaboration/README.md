# Collaboration — share links, teams, team landing, admin view

Subfolder of plan docs for the first coordinated step beyond single-user. Eight
phases, locally numbered 01–08 within this folder. The root
[`../README.md`](../README.md) points here but doesn't track status for these
phases — this file is the authoritative index.

## Why

The product so far is single-account: every visitor gets an anonymous account,
works through the full linear course list, and nothing is shared. These eight
phases add five user-facing capabilities, aimed at teams (FRC or otherwise)
running their own season through the site:

1. **Published read-only share links** — a user publishes their work for one
   lesson behind a slug-based URL and updates it on demand.
2. **Teams** with multiple admins, custom names (no team-number field), and
   configurable invite links. No single-account ownership.
3. **Team-curated landing** that replaces the default full course list for team
   members: admin-authored ordered lessons with full-markdown comments between
   them, plus seed presets. Members can escape via `?all` with a banner pointing
   back to the team space.
4. **Live co-editing** of a project while the owner is present, with writable
   share links and per-project settings. No long-divergence CRDT merge — session
   ends when the owner leaves, Y.Doc flushes to D1 as a `SourceMap`.
5. **Live team presence**: admins watch members flow through lessons in real
   time (including fast quizzes they enter and leave in seconds) with a
   lightweight in-lesson progress signal, plus a **Jump in** button when a
   member has a live co-edit session.

Admins can also see any team member's work and a progress summary. The editor
surfaces a hover warning so a member always knows admins can see their code, and
a passive chip when an admin is actively watching.

## Terminology (do not drift)

- **Admin** and **member**. Never "mentor", "coach", "student", "learner",
  "pupil". The system has no coupling to a classroom role — people running their
  own teams are first-class.
- **Team** has a **name** only. No team-number field.
- **Invite** (not "invitation") for consistency with existing code.
- **Share link** (lesson-level public sharing) is distinct from **invite link**
  (team joining).

## Phase order + status

| #   | Phase                               | File                                                           | Status            | Depends on                    |
| --- | ----------------------------------- | -------------------------------------------------------------- | ----------------- | ----------------------------- |
| 01  | Share links                         | [`01-share-links.md`](./01-share-links.md)                     | planned           | —                             |
| 02  | Teams foundation                    | [`02-teams-foundation.md`](./02-teams-foundation.md)           | planned           | —                             |
| 03  | Team admin visibility + editor warn | [`03-team-admin-visibility.md`](./03-team-admin-visibility.md) | planned           | 02                            |
| 04  | Team-curated landing page           | [`04-team-landing.md`](./04-team-landing.md)                   | planned           | 02                            |
| 05  | Admin per-member progress view      | [`05-admin-progress-view.md`](./05-admin-progress-view.md)     | planned           | 02, 04 (uses 03)              |
| 06  | Live co-editing                     | [`06-live-coedit.md`](./06-live-coedit.md)                     | planned           | 01                            |
| 07  | Single-stream history viewer        | [`07-history-viewer.md`](./07-history-viewer.md)               | planned (blocked) | 06 + event-engine seek rework |
| 08  | Team live presence                  | [`08-team-presence.md`](./08-team-presence.md)                 | planned           | 02 (enhances 05, 06)          |

## Dependency diagram

```
    ┌───── 01 Share links ─────── 06 Live co-edit ─────── 07 History viewer
    │                              │
    02 Teams foundation ──┬── 03 Admin visibility ──┐
                          ├── 04 Team landing ─── 05 Admin progress
                          └── 08 Team presence ─────┘  (feeds live state into 05)
```

- 01 is independent and can ship any time.
- Once 02 lands, 03, 04, and 08 are parallelizable.
- 05 needs 02 + 04 (uses the landing JSON to classify "assigned") and reuses the
  admin-view helpers from 03.
- 06 depends on 01 only (`project_share.can_edit` extension).
- 07 is blocked on the pending `packages/events/engine.ts` seek-rework.
- 08 is independent of 06 and 07 but composes cleanly with both — the admin
  "Jump in" button in 08 uses the admin-mint endpoint 06 adds.
- Suggested ship order: 01 → 02 → 06 → 08 → (03, 04, 05 in parallel) → 07. That
  lands live co-edit + admin live presence fastest; the richer static progress
  UI and the history viewer follow.

## Cost expectations

At 3,000 registered members / 500 DAU / 20 teams, all eight phases combined cost
roughly $5–15/mo on top of the Cloudflare Workers Paid baseline. D1 is nowhere
near its limits; the two new Durable Object classes (`ProjectSession` in 06,
`TeamPresence` in 08) are the only non-trivial line items and come to &lt; $3/mo
thanks to WebSocket hibernation.

Full cost model in the master planning note at
`.claude/plans/i-m-curious-what-would-toasty-lollipop.md`.

## Architecture snapshot (what the project already has)

- **Auth** — better-auth with anonymous plugin. `user.isAnonymous`,
  `user.lastInteractionDebouncedAt`. Anonymous deletion date is computed by
  `anonymousDeletionAt()` in `web/src/server/cleanup.ts` and surfaced on
  `SessionSummary.userDeletionAt`.
- **Code storage** — `project` table, keyed `(user_id, binding_key)`, VFS as
  `SourceMap` JSON in the `files` column. Access via
  `getOrCreateBoundProject(userId, bindingKey, seed)`.
- **Progress** — `lesson_started`, `lesson_finished`, `placement` tables.
- **Editor chrome top-left** — `toolbarLeft` prop on
  `packages/editor/src/Variants/_shared/CodeWorkbenchShell.tsx`. The lesson
  route feeds `<ProjectArchiveMenu title=…>` into it today.
- **Tooltip primitive** — `packages/ui/src/HoverCard/HoverCard.tsx`.
- **Markdown rendering** — `packages/markdown/src/mdx/provider.tsx`
  (`useMDXComponents`).
- **Landing page** — `web/src/routes/index.tsx` →
  `web/src/components/Landing/LandingLessons.tsx`.
- **Lesson entry visuals** — `CourseCard`, `NavCard`.
- **Drag-and-drop** — existing `@thisbeyond/solid-dnd` integration. Reusable
  pattern in `packages/quiz/src/DragReorderPane.tsx`; also used in
  `web/src/routes/placement.tsx`, `packages/workbench/src/TabStack.tsx`, and
  `packages/ui/src/FileTree/FileTree.tsx`. Do not pull in another DnD lib.
- **IDs** — `crypto.randomUUID()` everywhere. No existing short-slug util —
  Phase 01 introduces `packages/db/src/util/short-id.ts`, reused for team invite
  slugs.
- **Event dispatcher + replay** — `@week0/events` already records Monaco / file
  / run / highlight events and replays them via `ReplayEngine` through a
  `FileSink`. Phase 06 extends `EditEvent` with `authorId` + `remote`; Phase 07
  reads the dispatcher snapshot into the viewer. Don't invent a parallel event
  stream — stamp the existing one.
- **VFS** — `@week0/vfs` is the one filesystem interface. Phase 06 adds
  `@week0/vfs-yjs/createYjsVFS(ydoc)` as a drop-in alternative to
  `createInMemoryVFS`. Everything downstream (`@week0/execution`, Monaco, tab
  bar, variants) keeps consuming the same `SourceMap` snapshot shape.
- **Durable Objects** — none exist today. Phases 06 + 08 introduce
  `PROJECT_SESSION` and `TEAM_PRESENCE` DO classes respectively.

## Cross-cutting rules (apply to every phase here)

- **Terminology** — admin/member only, as above. If `mentor`, `coach`,
  `student`, or `learner` appears in a PR, fix before merge.
- **i18n** — every user-visible string goes through paraglide
  (`web/messages/en.json` + `pirate.json`). Add message IDs for all warnings,
  Admin Controls labels, invite retention option labels, the back-banner copy,
  the editor hover copy, and the progress summary sentence.
- **Theming** — no raw Tailwind color classes. Warnings →
  `text-diagnostic-warning`. Destructive actions → `text-accent-danger`. Info →
  `text-accent-primary`. See `web/src/styles.css` role list.
- **Anon cascades** — `project_share`, `team_member`, and any FK to `user` must
  declare `ON DELETE CASCADE` (or `SET NULL` for `created_by` where the row
  should survive its creator). The existing anonymous-cleanup cron must sweep
  these without manual intervention. If an anon admin's expiration would leave a
  team with zero admins, cascade-delete the team.
- **Content ownership** — preset lesson lists in Phase 04 are curriculum
  decisions. Author with the curriculum owner before merging. Agents must not
  invent the lesson sequence (CLAUDE.md "Lesson content").
- **Migrations** — schema source under `packages/db/src/schema/`; generate via
  `pnpm --filter week0-web db:generate`; apply locally with
  `pnpm --filter week0-web db:migrate`.
- **Shared read-only viewer** — factor `<ReadOnlyLessonView>` in Phase 01 (share
  viewer) and reuse in Phase 03 (admin member project viewer). Same render,
  different auth + data source.
- **Durable-Object WebSockets** — always use the hibernation API
  (`state.acceptWebSocket(ws)`). A non-hibernatable WS holds CPU billing against
  the DO; at the scales these phases assume, that's the difference between &lt;
  $3/mo and a surprise bill. Phases 06 + 08 both rely on hibernation.
- **WS rate limiting** — every member-sent message on a WS is a DO
  request-billed event. New WS surfaces must enforce a per-socket token bucket
  (default 5 msg/s burst 10) and close with a typed reason on violation. Phase
  08 ships the first of these; reuse the helper when adding later surfaces.

## Per-phase planning workflow

Same cadence as the root:

1. User + agent re-read `0N-*.md` just before executing the phase.
2. Re-run `/plan` if scope has shifted since first write; otherwise this file is
   the plan.
3. ExitPlanMode → implement.
4. Flip Status above from `planned` → `in-progress` → `done`.
