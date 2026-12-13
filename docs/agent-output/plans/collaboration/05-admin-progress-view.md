# Phase 05 — Admin per-member progress view

**Status:** planned **Depends on:** phase 02 (teams foundation), phase 04 (team
landing — defines "assigned"). Reuses helpers from phase 03.

## Context

An admin opens a team member's page and wants a one-line answer to "how is this
person doing?". The curated landing from Phase 04 implicitly defines a set of
**assigned** lessons; the `placement` table defines pass-outs; everything else a
member has finished is **extra unassigned**.

The target string, rendered at the top of `/teams/$teamId/members/$userId`
(route introduced in Phase 03):

> _They've completed {A} assigned lessons, {P} placed out, and {E} extra
> unassigned lessons._

Below the summary, a per-lesson breakdown so the admin can click through to any
project (via the Phase 03 read-only viewer).

## Decisions locked

- **"Assigned" is derived live** from `team_landing.items_json`. No separate
  "assigned" column on `project` or on anything else. If a lesson is removed
  from the curated list, it moves from assigned to unassigned retroactively;
  this is correct behavior.
- **"Placed out" trumps "completed"** when the lesson is both placed out and in
  `lesson_finished`. The summary counts it as placed out, not double-counted.
- **Unassigned counts only `lesson_finished`.** Started-but-not-finished lessons
  appear in the per-lesson breakdown but not in the summary count.

## Definitions (precise)

Let, for a `(teamId, memberUserId)` pair:

- `assigned` =
  `{ lessonId : item ∈ team_landing(teamId).items_json ∧ item.kind = "lesson" }`
- `placedOut` =
  `{ lessonId : row in placement for memberUserId with pass-out condition }`
  - Exact column to be confirmed against `packages/db/src/schema/placement.ts`
    during impl; the existing `loadPlacementPassedIds` helper used by
    `LandingLessons` already knows this — reuse it.
- `finished` = `{ lessonId : row in lesson_finished for memberUserId }`
- **A** `completedAssigned` = `|finished ∩ assigned|`
- **P** `placedOutCount` = `|placedOut|`
  - Admins may ask "but what about placed-out lessons that are also assigned?" —
    these still count as placed out (not as completed assigned), i.e.
    `completedAssigned` excludes anything in `placedOut`.
  - Precise: `A = |(finished ∩ assigned) \ placedOut|` `P = |placedOut|`
    `E = |finished \ assigned \ placedOut|`

## Data layer

`summarizeMemberProgress(teamId, userId)` in `packages/db/src/data/teams.ts`:

```ts
type MemberProgressSummary = {
  counts: {
    completedAssigned: number;
    placedOut: number;
    extraUnassigned: number;
  };
  assignedBreakdown: AssignedLessonRow[];
  unassignedBreakdown: UnassignedLessonRow[];
};

type AssignedLessonRow = {
  lessonId: LessonId;
  title: string;
  state: "not_started" | "started" | "finished" | "placed_out";
  projectId: string | null; // null when state is not_started or placed_out w/o project
};

type UnassignedLessonRow = {
  lessonId: LessonId;
  title: string;
  state: "started" | "finished";
  projectId: string;
};
```

Authorization reuses the Phase 03 admin-or-self check.

Implementation sketch:

1. Load `team_landing.items_json`, extract lesson IDs → `assigned` set.
2. Load `placement` → `placedOut` set.
3. Load `lesson_started` + `lesson_finished` for the member.
4. Load the member's `project` rows (needed to map `lessonId → projectId` for
   the breakdown links).
5. Compute counts + breakdown in TypeScript. Team-size workloads are small;
   don't over-optimize.

## Server fn (`web/src/server/teams-view.ts` — extend)

```ts
getMemberProgress({ teamId, userId }): Promise<MemberProgressSummary>
```

## UI

Extend `web/src/routes/teams/$teamId/members/$userId.tsx` (from Phase 03) to
render, in order:

1. `AnonAccountExpiryWarning variant="banner"` if member is anon (already in
   Phase 03).
2. `<ProgressSummary counts={…} />` — the single-sentence rendering.
3. `<AssignedLessonsTable rows={…} teamId userId />` — one row per assigned
   lesson. Columns: title, state badge, "View" link (to the read-only viewer;
   disabled when `projectId` is null).
4. `<UnassignedWorkList rows={…} teamId userId />` — one row per unassigned
   lesson the member has touched.

If the team's curated landing is empty, `AssignedLessonsTable` renders an
empty-state banner: _"Your team has no curated lessons yet. Everything this
member has done is listed below as 'other work'."_ and the `UnassignedWorkList`
title changes to _"Work"_.

### Progress summary copy

Paraglide message with named args:

```
"They've completed {assigned} assigned lessons, {placedOut} placed out, and {extra} extra unassigned lessons."
```

All three numbers are plural-aware via paraglide. Render 0 as literal 0 ("0
assigned lessons") — no empty-state branching; the full breakdown below
communicates that.

## Files

- Edit `packages/db/src/data/teams.ts` (add `summarizeMemberProgress`, export
  `MemberProgressSummary`).
- Edit `web/src/server/teams-view.ts` (thin wrapper around the data fn).
- Create `web/src/components/Teams/ProgressSummary.tsx`.
- Create `web/src/components/Teams/AssignedLessonsTable.tsx`.
- Create `web/src/components/Teams/UnassignedWorkList.tsx`.
- Edit `web/src/routes/teams/$teamId/members/$userId.tsx` — insert the new
  sections above the Phase 03 member projects list (consider whether the
  projects list is redundant with the breakdowns and can be removed; likely yes
  — if so, delete `<MemberProjectsList>` from that route).

## Verification

1. Unit tests on `summarizeMemberProgress` with fixtures covering:
   - Empty state: no landing items, no finishes, no placement → `A=0, P=0, E=0`.
   - Member finished 2 of 3 assigned, 0 placement, 1 off-list finish →
     `A=2, P=0, E=1`.
   - Lesson L is in `assigned` and `placedOut` and `finished` → counted only in
     `P` (placed-out wins over completed).
   - Repeated `lesson_started` entries without a matching finish for the same
     lesson → not counted in any bucket, surfaces as `"started"` in the
     breakdown only once.
   - Member's landing item removed between runs → count moves from `A→E` on the
     next read (verifies no caching of assigned ids beyond the single request).
2. `pnpm --filter week0-web test:e2e`:
   - Set up a team with a curated list of 3 lessons. Member completes 2 of
     them + 1 off-list lesson + 1 placement pass-out of an unrelated lesson.
     Admin opens the member page → summary reads exactly: _"They've completed 2
     assigned lessons, 1 placed out, and 1 extra unassigned lessons."_
   - Admin clicks a row in `AssignedLessonsTable` → opens the Phase 03 read-only
     viewer with the member's code.
3. Manual: verify empty-landing case renders the alternate messaging;
   anon-member case still shows the banner above the summary.

## Out of scope

- Aggregate team-level dashboards (e.g., "60% of team has finished lesson X").
  Later phase.
- Exporting progress as CSV / gradebook.
- Progress over time / trend lines.
- Notifications ("Alice just finished the first assigned lesson").
- Writable annotation of progress rows ("needs review", flags).
