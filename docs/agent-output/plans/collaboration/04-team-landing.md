# Phase 04 — Team-curated landing page

**Status:** planned **Depends on:** phase 02 (teams foundation)

## Context

Instead of the full course list, team members land on a page curated by their
team's admins: an ordered sequence of lessons with full-markdown comments
between them. Admins edit the list with drag-and-drop. Seed presets exist (e.g.
"Just what you need to write a robot") that admins can apply and then edit.

Members can escape to the standard full-course list with `?all`. When they do, a
banner at the top of the full list points them back.

## Decisions locked

- **Storage: single JSON blob.** `team_landing` has one row per team with an
  `items_json` array. The list is always loaded whole, and atomic rewrites are
  simpler than reordering child rows.
- **Comments: full markdown.** Rendered with the existing `@week0/markdown` MDX
  provider — same pipeline lessons use, same custom components available.
- **Presets ship as code**, not DB rows. Admins "apply" a preset to append
  items; after that the team's items are editable.
- **DnD lib: existing `@thisbeyond/solid-dnd`**, adapting
  `packages/quiz/src/DragReorderPane.tsx`. No new drag library.
- **?all is per-visit, not persisted.** A member reloading the bare `/` always
  sees the curated page.
- **Who sees the curated page.** A signed-in user with `active_team_id` set to a
  team they're a member of, and that team has ≥1 landing item. Non-members,
  signed-out visitors, and members without `active_team_id` see the standard
  `LandingLessons`.

## Schema

```ts
// packages/db/src/schema/team-landing.ts

export const teamLanding = sqliteTable("team_landing", {
  teamId: text("team_id")
    .primaryKey()
    .references(() => team.id, { onDelete: "cascade" }),
  itemsJson: text("items_json", { mode: "json" }).notNull().default("[]"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  updatedBy: text("updated_by").references(() => user.id, {
    onDelete: "set null",
  }),
});
```

### Item shape

```ts
// packages/db/src/data/team-landing-types.ts (or similar — exported for
// server + client consumers)
export type TeamLandingItem =
  | { id: string; kind: "lesson"; lessonId: LessonId }
  | { id: string; kind: "comment"; bodyMd: string };
```

- `id` is a client-generated UUID, stable across reorders — used as the DnD
  handle key and to minimise re-renders on edit.
- `lessonId` is a value from `@week0/metadata`'s generated `LessonId` type.
  Server validates that it exists in the current content tree on write; stale
  IDs are rejected rather than silently dropped (the author deserves to know).

## Server fns (`web/src/server/team-landing.ts`)

```ts
getTeamLanding({ teamId }): Promise<TeamLandingItem[]>
// Authorization: caller is member or admin of teamId.

setTeamLanding({ teamId, items }): Promise<void>
// Admin only. Validates each lessonId via @week0/metadata. Rejects on
// unknown IDs. Writes items_json atomically.

applyPreset({ teamId, presetId }): Promise<void>
// Admin only. Appends preset items to current items with freshly
// generated UUIDs so admin can rearrange.
```

## Presets

`packages/metadata/src/team-landing-presets.ts`:

```ts
export type TeamLandingPreset = {
  id: string; // stable short id, e.g. "write-a-robot"
  name: string; // human-readable
  description?: string;
  items: TeamLandingItem[];
};

export const TEAM_LANDING_PRESETS: TeamLandingPreset[] = [
  {
    id: "write-a-robot",
    name: "Just what you need to write a robot",
    description: "The minimal lesson path from zero to a running robot.",
    items: [/* curriculum owner's authored list */],
  },
];
```

**Content ownership.** The initial `items` for the "write a robot" preset is a
curriculum decision — author with the curriculum owner before merging (CLAUDE.md
"Lesson content"). Agents must not invent the lesson sequence. Until the author
signs off, ship the preset as an empty-items stub so the UI wiring can land
without baking in wrong content.

## Routes

### `/` loader

Branch:

```
if (url.searchParams.has("all")) {
  if (user?.activeTeamId) {
    renderLandingLessons({ withBackBanner: true });
  } else {
    renderLandingLessons({ withBackBanner: false });
  }
} else if (user?.activeTeamId && hasNonEmptyLanding(activeTeamId)) {
  renderTeamLanding(activeTeamId);
} else {
  renderLandingLessons({ withBackBanner: false });
}
```

### `/teams/$teamId/landing/edit`

Admin DnD editor. Loader ensures caller is admin.

## Components

### `<TeamLanding>`

`web/src/components/TeamLanding/TeamLanding.tsx`. Renders the ordered items.

- Lesson items reuse an entry UI adapted from `NavCard`. Progress info (started
  / finished / placed-out) is fetched the same way `LandingLessons` does it
  today — reuse `loadLessonsStarted`, `loadLessonsFinished`,
  `loadPlacementPassedIds` in the `/` loader.
- Comment items render through `useMDXComponents()` from `@week0/markdown`. Same
  component roster as lesson prose, so `<Callout>`, `<Figure>`, `<Video>`,
  `<Hl>` all work.
- Markdown is server-compiled at render time (not on write), so changing the MDX
  provider later picks up for existing comments.

### `<TeamSpaceBackBanner>`

`web/src/components/Landing/TeamSpaceBackBanner.tsx`. Pinned at the top of
`LandingLessons` when `?all` is set and user has `active_team_id`.

Copy:

> _This is the full course list. For what your team has curated press the
> button. [See team space]_

Clicking the button navigates to `/` without the query string, which re-enters
the curated branch.

Edit `web/src/components/Landing/LandingLessons.tsx` to accept an optional
top-banner slot so this doesn't become a prop pyramid — pass the banner through
the route.

### `<TeamLandingEditor>`

`web/src/components/TeamLanding/TeamLandingEditor.tsx`. Admin DnD list.

Structure:

- Toolbar above the list:
  - **Add lesson** → opens a lesson picker modal (reuses the metadata tree
    traversal from `LandingLessons` — browse units → chapters → lessons;
    multi-select).
  - **Add comment** → inserts a new comment item at the cursor position with an
    empty markdown body.
  - **Apply preset…** → dropdown listing `TEAM_LANDING_PRESETS`. Clicking
    appends the preset's items.
  - **Save** → calls `setTeamLanding`. Client keeps an unsaved-changes flag;
    navigating away prompts.
- The list itself is a `DragDropProvider` + `DragDropSensors` +
  `SortableProvider` from `@thisbeyond/solid-dnd`. Adapt
  `packages/quiz/src/DragReorderPane.tsx` into a reusable
  `<DragReorderList items={…} onReorder={…} renderItem={…}>` either in
  `@week0/ui` (headless) or inline in this editor — if the pattern isn't already
  general enough in quiz, factor it to `@week0/ui` so future surfaces (file tree
  groups, workbench, etc.) can reuse it.
- Each row has a drag handle, a "Remove" button, and a type-specific body:
  - Lesson row: the lesson title + unit/chapter breadcrumb + a link to swap the
    lesson (opens the picker).
  - Comment row: a markdown textarea with a live preview beside it (the preview
    uses the same MDX pipeline as member-facing rendering, so admins see what
    members will see).

## Files

- Create `packages/db/src/schema/team-landing.ts`.
- Create `packages/db/src/data/team-landing.ts` and
  `packages/db/src/data/team-landing-types.ts`.
- Create `web/src/server/team-landing.ts`.
- Edit `web/src/routes/index.tsx` — branching loader.
- Create
  `web/src/components/TeamLanding/{TeamLanding,TeamLandingEditor,LessonPickerModal,MarkdownCommentRow}.tsx`.
- Create `web/src/components/Landing/TeamSpaceBackBanner.tsx`.
- Edit `web/src/components/Landing/LandingLessons.tsx` — accept top-banner slot.
- Create `packages/metadata/src/team-landing-presets.ts` (stubbed; real lesson
  lists coauthored with the curriculum owner).
- Create `web/src/routes/teams/$teamId/landing/edit.tsx`.
- (Optional during impl) extract reusable DnD pane to
  `packages/ui/src/DragReorderList/` if the pattern feels general.

## Verification

1. `pnpm --filter week0-web typecheck`, `pnpm test`.
2. `pnpm --filter week0-web test:e2e` specs:
   - Admin applies the preset (even if stub-empty, verify applyPreset
     round-trips). Admin adds two lessons manually → member reloads `/` → sees
     them in order.
   - Admin drags the second lesson above the first → member reloads → new order.
   - Admin inserts a comment `### Heading\n**bold**` between lessons → member
     sees rendered markdown block between the two lesson entries.
   - Admin removes all items → member's `/` falls back to standard
     `LandingLessons` (no curated list means no curated render).
   - Member visits `/` → curated page. Visits `/?all` → full list with
     `<TeamSpaceBackBanner>`. Clicks "See team space" → returns to curated page.
   - Non-member visits `/` → standard full list, no banner.
3. Validation path: admin calls `setTeamLanding` with an invalid `lessonId` →
   server rejects with a readable message; editor surfaces it inline.

## Out of scope

- Shared draft editing (two admins editing the list concurrently). Last write
  wins; future phase could add optimistic concurrency.
- Scheduling items ("appear next Monday"), tags, prerequisite dag.
- Per-member progress on the landing itself (checkmarks rely on existing
  `lesson_finished`; nothing new).
- Picking a preset at team-creation time. Phase 02 just creates an empty team;
  admins apply a preset from the landing editor.
