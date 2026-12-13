# Phase 02 — Teams foundation

**Status:** planned **Depends on:** —

## Context

Introduces the team as a first-class entity. Any user (signed-in or anon) can
create teams, join via invite links with configurable retention, promote/demote
admins, and leave. Admins see an "Admin Controls" block pinned at the top of the
team page. No "owner" tier — admins are peers; leaving or demoting cannot drop a
team to zero admins.

This phase ships the data model, server fns, membership UX, invite management
UX, and the active-team picker. **Visibility of member projects (Phase 03) and
landing curation (Phase 04) are separate phases.**

## Decisions locked

- **Name only** — a team has a `name` text column. No team number, no "FRC"
  field. (Requested behavior on top of "custom team names".)
- **Multi-admin, no owner** — roles are `admin` and `member`. There is no owner
  role above admin. The invariant "team must have ≥1 admin" is enforced in the
  data layer on `leaveTeam`, `demoteMember`, and `disbandTeam` paths.
- **Solo creation allowed; UI nags for co-admin** — no hard block at creation. A
  dismissible nag banner appears in the Admin Controls block whenever the team
  has exactly one admin.
- **Invites are rows, not a column** — multiple invite links per team, each with
  a custom slug and configurable expiration. A newly created team auto-generates
  one default-retention (3d) invite so admins can share immediately.
- **Anonymous users can join** as members and as admins. Wherever an anon user
  is shown to another user, display the anon-expiry warning (one reusable
  component across this phase and 03/05).

## Schema

```ts
// packages/db/src/schema/teams.ts

export const team = sqliteTable("team", {
  id: text("id").primaryKey(), // UUID
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const teamMember = sqliteTable(
  "team_member",
  {
    teamId: text("team_id")
      .notNull()
      .references(() => team.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["admin", "member"] }).notNull(),
    joinedAt: integer("joined_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.teamId, t.userId] }),
  }),
);

export const teamInvite = sqliteTable(
  "team_invite",
  {
    id: text("id").primaryKey(), // UUID
    teamId: text("team_id")
      .notNull()
      .references(() => team.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(), // URL-safe, admin-editable
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }), // null = forever
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => ({
    uniqSlugPerTeam: uniqueIndex("team_invite_slug_per_team").on(
      t.teamId,
      t.slug,
    ),
  }),
);
```

### Retention presets

The server fn accepts a retention enum and computes `expiresAt` server-side:

| Preset      | Expires at             |
| ----------- | ---------------------- |
| `"1h"`      | now + 1 hour           |
| `"3d"`      | now + 3 days (default) |
| `"1w"`      | now + 7 days           |
| `"1mo"`     | now + 30 days          |
| `"6mo"`     | now + 180 days         |
| `"forever"` | `null`                 |

`"forever"` is accepted only after the client confirms a dialog ("Anyone who
ever sees this link can join the team. Prefer a limited retention unless you
have a reason."). Server doesn't enforce the confirmation — just records `null`.

### `user_config` extension

```ts
// packages/db/src/schema/users.ts  — add to existing userConfig table
activeTeamId: text("active_team_id").references(() => team.id, { onDelete: "set null" }),
teamPrefs: text("team_prefs", { mode: "json" }).default("{}"),  // dismissed-nag flags, etc.
```

`active_team_id` drives:

- Phase 04 default landing selection.
- Phase 03 editor warning (which team's admins see your code).

## Short-id util reuse

`packages/db/src/util/short-id.ts` (introduced in Phase 01) is reused with
`shortId(8, CROCKFORD_BASE32)` for default invite slugs. Admin-provided custom
slugs bypass the generator — they're validated for URL-safe characters and
uniqueness per team.

## Server fns (`web/src/server/teams.ts`)

```ts
createTeam({ name }): Promise<Team>
// - Any signed-in or anon user can create a team.
// - Caller becomes admin.
// - Also creates one default-retention (3d) invite with generated slug.

renameTeam({ teamId, name }): Promise<void>
disbandTeam({ teamId }): Promise<void>
// - Admin only. Cascades.

createInvite({ teamId, slug, retention }): Promise<TeamInvite>
updateInvite({ inviteId, slug?, retention? }): Promise<TeamInvite>
revokeInvite({ inviteId }): Promise<void>
// - Admin only. Slug uniqueness per team.

joinTeamViaInvite({ slug }): Promise<Team>
// - Any user. Rejects on expired/revoked/missing, or if already a member.

leaveTeam({ teamId }): Promise<void>
// - Self-remove. Blocked if you are the last admin.

promoteMember({ teamId, userId }): Promise<void>
demoteMember({ teamId, userId }): Promise<void>
// - Admin only. Demoting last admin blocked.
```

### Admin-invariant guard

Inside `packages/db/src/data/teams.ts`, factor a helper:

```ts
export async function assertAdminRemains(
  tx,
  teamId,
  except?: { userId: string },
);
```

Called before any mutation that could reduce admin count. Throws a typed error
that the server fn translates into a user-visible message.

## Routes

- `/teams` — my teams list. Two primary actions: **Create team** (opens
  `CreateTeamDialog`) and **Join by code** (opens `JoinByCodeDialog` that
  accepts a slug or a full `/teams/join/...` URL).
- `/teams/$teamId` — team home.
  - Admin view: **Admin Controls** block pinned at the top (see below) + member
    list.
  - Member view: team info + leave button.
- `/teams/$teamId` subroutes:
  - `/teams/$teamId/members` — full member management table (opened from Admin
    Controls "Manage membership"). Promote/demote/remove.
  - `/teams/$teamId/invites` — invite management table (opened from Admin
    Controls "Manage invite links"). Create/edit/revoke/copy URL.
- `/teams/join/$slug` — confirmation page. Loader hits `getInviteBySlug`
  (public, no auth, returns team name + valid/expired/revoked state). If valid,
  button says "Join {teamName}" and fires `joinTeamViaInvite`. If invalid, shows
  "This invite is no longer valid."

## Admin Controls block

New `web/src/components/Teams/AdminControls.tsx`. Pinned at the top of
`/teams/$teamId` when the viewer is an admin. Contains:

1. Team name + rename button (inline edit or modal; simpler: modal).
2. **Manage membership** button → links to `/teams/$teamId/members`.
3. **Manage invite links** button → links to `/teams/$teamId/invites`.
4. Danger-zone collapsible: **Disband team** (confirm dialog typing team name).
5. **Solo-admin nag** banner shown whenever the team has exactly one admin:

   > _You're the only admin on this team. Add a co-admin — if you lose access
   > there's no one to manage the team._

   Dismissible per user (writes to `userConfig.teamPrefs` as
   `{ dismissedSoloNag: { [teamId]: timestamp } }`). Reappears if a second admin
   is removed and the user becomes solo again — invalidate dismissal when the
   admin count drops to 1.

## Settings-page Teams section

Edit `web/src/routes/settings/index.tsx` to append a **Teams** section:

- Lists all memberships with role.
- `active_team_id` picker. When >1 membership, radio-select. When 0, display an
  empty state with a link to `/teams`.

## Anon-expiry warning component

`web/src/components/Teams/AnonAccountExpiryWarning.tsx`:

```tsx
<AnonAccountExpiryWarning
  user={{ id, name, isAnonymous, userDeletionAt }}
  variant="inline" | "banner"
/>
```

Renders nothing when `!isAnonymous`. Otherwise:

- `"inline"` — warning icon with `HoverCard` showing _"This account will be
  deleted at {date}. Sign in with GitHub to keep the account."_
- `"banner"` — same copy as a top-of-page banner (used on
  `/teams/$teamId/members/$userId` in Phase 03/05).

Loaders that render member lists must include `userDeletionAt` in the shape they
return — compute per member via the same `anonymousDeletionAt()` util from
`web/src/server/cleanup.ts` as the session summary.

## Files

- Create `packages/db/src/schema/teams.ts`.
- Edit `packages/db/src/schema/users.ts` (extend `userConfig` with
  `active_team_id` and `team_prefs`).
- Create `packages/db/src/data/teams.ts` (CRUD + admin-invariant helpers).
- Create `web/src/server/teams.ts`.
- Create `web/src/routes/teams/index.tsx`.
- Create `web/src/routes/teams/$teamId.tsx`.
- Create `web/src/routes/teams/$teamId/members.tsx`.
- Create `web/src/routes/teams/$teamId/invites.tsx`.
- Create `web/src/routes/teams/join/$slug.tsx`.
- Create
  `web/src/components/Teams/{TeamList,AdminControls,MembersTable,InvitesTable,CreateTeamDialog,JoinByCodeDialog,AnonAccountExpiryWarning}.tsx`.
- Edit `web/src/routes/settings/index.tsx` (add Teams section).
- Migration via `pnpm --filter week0-web db:generate`.

## Verification

1. `pnpm --filter week0-web typecheck`.
2. `pnpm --filter week0-web test`.
3. `pnpm --filter week0-web test:e2e` specs:
   - Create team → default invite exists → copy URL → second browser context
     joins → appears in member table.
   - Admin promotes member → original admin leaves → succeeds. Attempts to leave
     again → blocked with the last-admin message.
   - Admin creates an invite with 1h retention → write a backdated `expires_at`
     directly in the test DB → join fails with "no longer valid".
   - Anon user joins via URL → member list shows `AnonAccountExpiryWarning` with
     a valid date on that row.
4. Manual: confirm the "forever" invite flow triggers the confirm dialog. Admin
   Controls block renders only for admins. Solo-admin nag appears, dismissible,
   reappears when count drops back to 1.

## Out of scope

- Visibility into member work (Phase 03).
- Team-curated landing page (Phase 04).
- Per-member progress view (Phase 05).
- Billing / limits.
- Audit log of admin actions.
- Transfer-admin flow beyond promote + leave (deliberately: there is no owner
  role to transfer).
