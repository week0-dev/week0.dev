# Phase 03 — Team admin visibility + editor warning

**Status:** planned **Depends on:** phase 02 (teams foundation)

## Context

Team admins get read-only access to every `project` row owned by any member of
their team. Members get a persistent hover indicator in the editor whenever
they're writing code in a context where team admins can see it. Honest surfacing
of the visibility is the point — the indicator doesn't block; it informs.

## Decisions locked

- **Scope: every project a member owns.** No per-lesson designation, no
  "assignment" marker on `project`. Any `project` row where
  `user_id ∈ team_member(team_id)` is readable by any admin of that team.
- **Read-only only.** Admins cannot edit, cannot run, cannot leave comments.
  Writes come in later phases if/when designed intentionally.
- **Indicator visibility.** Shown when the member has `active_team_id` set, that
  team has at least one admin other than the viewer, and the variant actually
  hosts editable code (CodeRunner, Simulate).

## Data layer additions

In `packages/db/src/data/teams.ts` (extended from Phase 02):

```ts
listProjectsForTeamMember(teamId, memberUserId): Promise<ProjectSummary[]>
// Authorization: caller is admin of teamId OR caller.id === memberUserId.

getProjectForTeamMember(teamId, memberUserId, projectId): Promise<ProjectWithVfs>
// Same authorization. Returns VFS for the read-only viewer.

listTeamAdmins(teamId): Promise<{ id: string; name: string; isAnonymous: boolean }[]>
// Public to members + admins of the team. Used by the editor indicator.
```

Project summaries include lesson title (looked up via `@week0/metadata` from
`binding_key`), `updated_at`, and a `has_been_started_or_finished` flag.

## Server fns (`web/src/server/teams-view.ts`)

```ts
getTeamMemberProjects({ teamId, userId });
getTeamMemberProject({ teamId, userId, projectId });
getTeamAdminsForBanner({ teamId }); // cheap: ids + names only
```

The last one is called from the lesson route loader (it must not add latency).
Cache aggressively per request.

## Routes

- `/teams/$teamId/members/$userId` — admin page for one member.
  - Loader: ensures caller is admin of `teamId`. Returns the member's `user`
    fields (including `isAnonymous` + `userDeletionAt`), their project list, and
    a flag for the Phase 05 progress summary (which will be slotted in there
    later).
  - Renders `AnonAccountExpiryWarning variant="banner"` at top when
    `member.isAnonymous`.
  - Below: `MemberProjectsList` — one row per project linking to the read-only
    viewer.
- `/teams/$teamId/members/$userId/projects/$projectId` — read-only mounted
  editor.
  - Loader calls `getTeamMemberProject`. 404 on authorization mismatch.
  - Renders `<ReadOnlyLessonView>` (from Phase 01) with the project's snapshot +
    `lesson_id`.

## Editor warning indicator

New component `web/src/components/Teams/TeamVisibilityIndicator.tsx`. Injected
into the `toolbarLeft` slot of `CodeWorkbenchShell`, next to
`ProjectArchiveMenu`.

### Logic

- Reads `activeTeamId` from `SessionSummary` (the `userConfig.active_team_id`
  value, surfaced by extending `summarizeSession` in Phase 02 — if Phase 02
  omits this, add here).
- The lesson route loader
  (`web/src/routes/units/$unitSlug/$chapterSlug/$lessonSlug.tsx`) calls
  `getTeamAdminsForBanner({ teamId: activeTeamId })` only when `activeTeamId` is
  set. Result is passed to the variant through the existing route data shape.
- `<TeamVisibilityIndicator>` renders nothing when:
  - `activeTeamId` is null, or
  - the returned admin list is empty or contains only the current user.

### Visual

A small warning glyph (reuse an existing icon from the recent "vendor icons"
set; fall back to a generic `AlertTriangle`-style glyph if none fits
semantically). Wrapped in `HoverCard` (`packages/ui/src/HoverCard/`) with
`trigger="hover"`.

Hover body:

> _Your team's admins including {NAME}, {NAME} are able to see whatever code you
> write. They are unable to edit your code._

Name formatting:

- Up to three admin names, comma-separated, final "and" before the last: "Alice,
  Bob and Carol".
- More than three: "Alice, Bob, Carol and 2 more".

All strings go through paraglide (`m.teamVisibilityHover(…)` with named args).

### Variant coverage

- `CodeRunner`, `Simulate` — render the indicator (they host editable student
  code via `CodeWorkbenchShell`).
- `Reading`, `Quiz`, `Wire` — do **not** render it. Reading has no code entry,
  Quiz stores its own state, and Wire's circuit data is a separate model (in
  scope only if a future phase wants admin visibility of circuit edits).

### No indicator in the read-only viewer

The admin viewer and share viewer both mount `<ReadOnlyLessonView>`, which never
shows the indicator — it's not the viewer's code they'd be writing.

## Reused + shared pieces

- `<ReadOnlyLessonView>` from Phase 01 (shared).
- `AnonAccountExpiryWarning` from Phase 02 (shared).
- `HoverCard` from `@week0/ui`.

## Files

- Edit `packages/db/src/data/teams.ts` (add the three functions above; extend
  `summarizeSession` to include `activeTeamId` if Phase 02 didn't).
- Create `web/src/server/teams-view.ts`.
- Create `web/src/components/Teams/TeamVisibilityIndicator.tsx`.
- Create `web/src/components/Teams/MemberProjectsList.tsx`.
- Create `web/src/routes/teams/$teamId/members/$userId.tsx`.
- Create `web/src/routes/teams/$teamId/members/$userId/projects/$projectId.tsx`.
- Edit `web/src/routes/units/$unitSlug/$chapterSlug/$lessonSlug.tsx` — fetch
  admin names in the loader when `activeTeamId` is set, and pass the indicator
  into `toolbarLeft`.

## Verification

1. `pnpm --filter week0-web typecheck`, `pnpm test`.
2. `pnpm --filter week0-web test:e2e` specs (two browser contexts):
   - Admin A, member B. B types code in a lesson → A opens
     `/teams/.../members/B/projects/P` → sees the code → tries to type → editor
     is read-only (Monaco API assertion + no save/run buttons).
   - B sets `active_team_id` to the team → opens any lesson →
     `TeamVisibilityIndicator` present with A's name in hover copy. B clears
     `active_team_id` → indicator gone.
   - B's team has 5 admins → hover shows first 3 + "and 2 more".
   - B's team has only themselves as admin → indicator not rendered (no one else
     to see the code).
3. Manual: hover wording exactly matches the spec (quoted above).

## Out of scope

- Writable admin access.
- Admin comments / feedback on member code.
- Live tailing of member edits as they happen (beyond what a simple reload
  gives).
- Any role beyond admin/member (viewer, observer, etc.).
- Per-project privacy opt-outs. The admin-visibility bargain is team-wide;
  opting a specific project out isn't supported.
