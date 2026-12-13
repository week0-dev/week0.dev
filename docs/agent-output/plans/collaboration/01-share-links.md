# Phase 01 — Share links

**Status:** planned **Depends on:** —

## Context

A user has code in a lesson's project and wants to show someone. Right now
there's nothing — no export, no public URL. This phase adds per-project
read-only share links. One link per `(user_id, binding_key)`.

**Model: live, with explicit "Update link".** Publishing snapshots the VFS into
a `project_share` row; the publisher dialog has an "Update link" button that
re-snapshots current state on demand. The author controls what viewers see; a
viewer never sees edits the author hasn't deliberately pushed.

Share links are **secret by slug, not discoverable**. We never list them
anywhere public. Anyone with the URL can view.

## Scope

- One share per project. Publish, update, unpublish.
- Public viewer route `/share/<slug>` with no auth.
- Read-only lesson view (Monaco locked, no run/save), reused later in Phase 03
  for the admin member-project viewer.
- Warnings in the publisher dialog, with the anon-expiry warning added when the
  author is anonymous.

**Not in scope:**

- Public listings, shares feed, social discovery.
- Per-file sharing (always publishes the whole project VFS).
- Comments, forks, or writable share links.
- Whole-portfolio share (user-level).

## Schema — `project_share`

```ts
// packages/db/src/schema/project-share.ts
export const projectShare = sqliteTable("project_share", {
  id: text("id").primaryKey(), // UUID
  projectId: text("project_id")
    .notNull()
    .references(() => project.id, { onDelete: "cascade" })
    .unique(), // one share per project
  slug: text("slug").notNull().unique(), // ~12-char base62
  snapshot: text("snapshot", { mode: "json" }).notNull(), // SourceMap at publish/update
  activeFile: text("active_file").notNull(),
  title: text("title").notNull(), // display title
  lessonId: text("lesson_id").notNull(), // mirrors project.binding_key
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
```

`ON DELETE CASCADE` from `project` propagates transitively through
`project.user_id` → `user`, so the existing anonymous-cleanup cron sweeps share
rows without new code.

## Short-id util

No such helper exists today — add one, reused by Phase 02's invite slugs.

```ts
// packages/db/src/util/short-id.ts
export function shortId(length = 12, alphabet = BASE62): string;
```

Uses `crypto.getRandomValues()`. Parameterize length and alphabet so Phase 02
can request 8-char Crockford-base32 slugs.

## Server fns

```ts
// web/src/server/share.ts
publishShare({ projectId }); // upsert, snapshots VFS
refreshShare({ shareId }); // re-snapshot current project.files
unpublishShare({ shareId }); // delete row
getShareBySlug(slug); // public (no requireUser); returns snapshot + lessonId
```

Authorization: the first three require the caller own `projectId`'s project.
`getShareBySlug` is public.

## Publisher UX

Add a **Share** entry to `ProjectArchiveMenu` (open the existing dropdown and
add an item; `web/src/components/ProjectArchiveMenu/`). Clicking opens a new
`<ShareDialog>`.

Dialog states:

| State      | Primary action   | Secondary |
| ---------- | ---------------- | --------- |
| not shared | **Publish link** | —         |
| shared     | **Update link**  | Unpublish |

When shared, the dialog shows a copyable URL `<origin>/share/<slug>` and a
"Copy" button. A grid of the warnings below is always visible when the dialog is
open.

### Warnings

Always present:

> **Anyone with this link can see your code.** We never show your link publicly,
> but be careful about putting private information in publicly accessible
> places.

When `session.user.isAnonymous`:

> **Your account is scheduled for deletion on {userDeletionAt}.** This link will
> stop working then. [Sign in with GitHub] to keep it.

`userDeletionAt` is already on `SessionSummary` from `web/src/server/session.ts`
— no new session fields needed.

## Viewer route

`web/src/routes/share.$slug.tsx`:

- Loader calls `getShareBySlug(params.slug)`. 404 on miss.
- Returns `{ snapshot, activeFile, title, lessonId }`.
- Renders the new `<ReadOnlyLessonView>` component with those props.

### `<ReadOnlyLessonView>`

Factored under `packages/editor/src/ReadOnlyLessonView/`. Wraps
`CodeWorkbenchShell` with:

- Monaco configured `readOnly: true` (confirm the editor exposes this via props;
  add it if not).
- `toolbarLeft`: the lesson title (no `ProjectArchiveMenu`, no edit menu).
- No Run / Format / Layout buttons in the right toolbar.
- Lesson prose + tests from the lesson route's content index are loaded with the
  same `getContentIndex(getLocale())` call paths as the regular lesson route.

Phase 03 reuses this component for the admin member-project viewer. Keep
auth/data-source concerns out of the component — it just renders a VFS + lesson
id.

## Files

- Create `packages/db/src/schema/project-share.ts`.
- Create `packages/db/src/util/short-id.ts`.
- Create `packages/db/src/data/share.ts` (CRUD + lookup).
- Create `web/src/server/share.ts`.
- Create `web/src/routes/share.$slug.tsx`.
- Create `web/src/components/ShareDialog/ShareDialog.tsx`.
- Edit `web/src/components/ProjectArchiveMenu/*` (add Share entry).
- Create
  `packages/editor/src/ReadOnlyLessonView/{ReadOnlyLessonView.tsx,index.ts}`.
- `pnpm --filter week0-web db:generate` produces
  `web/drizzle/XXXX_project_share.sql`.

## Verification

1. `pnpm --filter week0-web typecheck`.
2. `pnpm --filter week0-web test` (storybook project passes).
3. `pnpm --filter week0-web test:e2e` with a new spec:
   - Anon user opens a lesson, types code, opens Share dialog, publishes, copies
     URL.
   - Second browser context (clean storage) opens URL → sees the code; the
     editor is read-only; no Run/Save buttons.
   - Author edits code, clicks **Update link**, reloads viewer → new code.
   - Unpublish → viewer returns 404.
4. Manual: confirm the anon-deletion warning is present for anon authors and
   absent for signed-in authors. Confirm the "anyone with this link" warning is
   always present.

## Out of scope / deferred

- Password-gated shares.
- Expiring share links (unlike team invites, these are assumed durable until
  unpublish or account deletion).
- Analytics of who viewed a share.
