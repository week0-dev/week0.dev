# Phase 08 — Team live presence

**Status:** planned **Depends on:** phase 02 (teams foundation — `team_member`,
`active_team_id`). Enhances phase 05 (admin progress view) and phase 06
(`collab_session` + admin jump-in path).

## Context

Phase 05 renders a member's progress as a snapshot the admin pulls on page load.
That's fine for "how is this member doing overall?" but answers nothing for
"who's on the system right now?" or "watch this cohort tonight as they work
through unit 02." Fast lessons (quizzes, short readings) can be entered and left
in seconds — a polled HTTP view misses them entirely.

This phase adds **live team presence**: every member's tab opens a hibernated
WebSocket to a per-team Durable Object on app mount. The DO holds in-memory
`MemberState` (what lesson each member is on, time in lesson, a lightweight
progress signal) and broadcasts deltas to any admin socket connected to the same
team. Hibernation keeps idle cost near zero.

The admin dashboard renders two things with this feed: a **Currently on** strip
(one card per online member, with a jump-in button when their `collab_session`
is live) and a short **Recent activity** feed so fast enter/leave events don't
vanish.

## Decisions locked

- **Member → admin broadcast only.** Members don't receive each other's presence
  by default. Peer gossip is a separate product decision; this phase stays cheap
  and narrowly scoped.
- **One DO per team**, keyed by `teamId`. Multi-team users open one WS for their
  `active_team_id` (Phase 02's `userConfig` column). Switching active team on
  the settings page closes and reopens the socket.
- **Lesson transitions are the primary signal.** Everything else (progress
  metrics, session-live crossover from Phase 06) is additive.
- **Progress metric v1 = lines-of-code**, for code lessons only. Future
  `kind: "objectives"` reserved in the wire protocol. Reading / quiz lessons
  send presence but no progress metric in v1.
- **Progress debounce = 10 seconds.** The plan's earlier 2 s was over eager; 10
  s costs 5 × fewer DO messages for no admin-visible freshness loss. Set this in
  `@week0/presence/client`.
- **Rate-limit on the server side.** Reject member messages at &gt; 5 /s per
  socket. Prevents a buggy / malicious client from running up the DO request
  bill.

## Wire protocol (`@week0/presence/protocol`)

```ts
// packages/presence/src/protocol.ts
export type MemberMsg =
  | { type: "hello"; userId: string; teamId: string }
  | { type: "lesson-enter"; lessonId: string; at: number }
  | { type: "lesson-leave"; lessonId: string; at: number }
  | { type: "progress"; lessonId: string; metric: ProgressMetric }
  | { type: "heartbeat"; at: number };

export type ProgressMetric =
  | { kind: "lines-of-code"; value: number }
  | { kind: "objectives"; done: number; total: number } // reserved
  | { kind: "quiz"; answered: number; total: number }; // reserved

export type AdminMsg =
  | { type: "snapshot"; members: MemberState[] }
  | { type: "delta"; event: MemberEvent };

export type MemberState = {
  userId: string;
  displayName: string;
  isAnonymous: boolean;
  lessonId: string | null;
  lessonEnteredAt: number | null;
  progress: ProgressMetric | null;
  activeSessionId: string | null; // non-null when ProjectSession live
};

export type MemberEvent =
  | { kind: "online"; member: MemberState }
  | { kind: "offline"; userId: string }
  | { kind: "lesson"; userId: string; lessonId: string; at: number }
  | { kind: "progress"; userId: string; progress: ProgressMetric }
  | { kind: "session-live"; userId: string; sessionId: string }
  | { kind: "session-dead"; userId: string };
```

JSON frames. No CRDT, no binary protocol.

## Durable Object — `TeamPresence`

One instance per `teamId`. Binding `TEAM_PRESENCE` on `web/wrangler.jsonc` for
all three envs, with a migration entry.

- `fetch(req)` — WebSocket upgrade. Role resolved from auth:
  - Member: `team_member { teamId, userId: session.user.id }` exists.
  - Admin: same row with `role = "admin"`.
  - Otherwise 403.
- In-memory map `Map<userId, MemberState>`. Pure in-memory — everything derives
  from the live socket set; on eviction, members reconnect and repopulate.
- On member message:
  - `hello` — set `MemberState`, broadcast `online` to admins.
  - `lesson-enter` / `lesson-leave` — update `lessonId`, `lessonEnteredAt`,
    broadcast `lesson` delta.
  - `progress` — update `progress`, broadcast `progress` delta.
  - Anything else → drop silently.
- On member WS close — remove from map, broadcast `offline`.
- On admin connect — send full `snapshot`.
- On DO eviction — everyone reconnects; the next `hello` from each rebuilds
  state. Phase 06's `collab_session` row still answers "is there a live project
  session right now?" during the gap.
- Cross-DO hook: `ProjectSession` (Phase 06) notifies on session start/end via
  `env.TEAM_PRESENCE.get(team).fetch("/notify-session", { method: "POST", body: {userId, sessionId, state} })`
  so the admin's `activeSessionId` tracks even if presence state and session
  state race.
- Server-side rate limit: per-WS token bucket, 5 msg/s burst 10. Oversend →
  close WS with reason `"rate-limited"`.
- Connection cap per DO: refuse new upgrades at &gt; 500 connections, close with
  `"team-too-large"`. Deferred to a later capacity phase if teams grow past
  this.

## Client — `@week0/presence/client`

- `createPresenceConnection({ teamId, role, url })` — opens WS with
  reconnect-on-drop (exponential backoff capped at 30 s). Returns a Solid signal
  of connection state + a `send(msg)` fn.
- `createPresenceStore({ teamId })` — admin-side consumer. Subscribes to the WS,
  applies `snapshot` + `delta`s to a signal of `Map<userId, MemberState>`. Also
  keeps a bounded ring of the last 60 s of `MemberEvent`s for the activity feed.
- `useLocalPresence()` — member-side emitter. Call once from the presence root
  effect.

### Where it mounts

One mounted-once effect in `web/src/router.tsx` (or `web/src/root.tsx` —
whichever is the root module-eval entry). Reads `session.user.activeTeamId`:

- `null` — do nothing. Solo users pay zero.
- non-null — open `createPresenceConnection({ teamId, role: "member" })` and
  send `hello`.

Lesson route emits enter/leave:

```ts
// web/src/routes/units/$unitSlug/$chapterSlug/$lessonSlug.tsx
onMount(() => {
  presence?.send({ type: "lesson-enter", lessonId, at: Date.now() });
});
onCleanup(() => {
  presence?.send({ type: "lesson-leave", lessonId, at: Date.now() });
});
```

TanStack Solid Router fires the previous route's `onCleanup` before the next
route's `onMount` during client-side navigation, so enter/leave ordering is
stable across fast transitions.

### Lines-of-code progress

`packages/editor/src/Variants/CodeRunner/code-runner-store.tsx` already has
`files()` as a Solid signal. Add:

```ts
createEffect(() => {
  const files = store.files();
  // debounce inside the effect
  scheduleProgressSend(() => {
    const lines = Object.values(files).reduce(
      (n, s) => n + s.split("\n").length - 1,
      0,
    );
    presence?.send({
      type: "progress",
      lessonId: currentLessonId,
      metric: { kind: "lines-of-code", value: lines },
    });
  }, 10_000); // 10 s debounce — see "Decisions locked"
});
```

~15 LOC of glue. Reading / quiz lessons don't mount this effect.

## Admin dashboard integration

Phase 05 already defines `/teams/$teamId/members/$userId.tsx`. This phase adds
**above** the existing progress summary a top-of-page **Live now** strip that
spans the whole team, not just the viewed member.

- `web/src/components/Teams/LiveNowStrip.tsx` — new. Uses
  `createPresenceStore({ teamId })`. Renders `MemberState[]` as cards sorted by
  `(online desc, lessonEnteredAt desc)`:
  - Avatar + display name.
  - `on {lessonTitle} · 3m` (time-in-lesson derived from `lessonEnteredAt`).
  - Progress chip when present (`"5 lines"` for `lines-of-code`).
  - **Jump in** button when `activeSessionId` is non-null → links to
    `/api/collab/admin-join?projectId=…` (route added in Phase 06).
- `web/src/components/Teams/RecentActivityFeed.tsx` — new. Collapsible. Shows
  the last 60 s of `MemberEvent`s as a chronological list: _"Alice entered
  'Variables'" · 14 s ago_.

Phase 05's existing progress summary + breakdown remain unchanged below the
strip. No rework of 05 required.

On the member side (Phase 03's editor warning already says "admins can see your
code"), add a passive **Admin X is watching** chip to the `toolbarLeft` when any
admin WS is currently connected to the team and the editor is on this member's
active lesson. Toggled via a new signal in `createPresenceConnection` for
members (receive from DO: `watching: boolean`).

## Files

- Create `packages/presence/{package.json,tsconfig.json}` (workspace package
  `@week0/presence`).
- Create `packages/presence/src/protocol.ts`.
- Create `packages/presence/src/client.ts` — WS client, reconnect,
  `createPresenceConnection`, `createPresenceStore`, `useLocalPresence`.
- Create `packages/presence/src/server.ts` — DO-side pure state machine
  (`PresenceState` with `onMemberMsg`, `onAdminConnect`, `onDisconnect`,
  `onSessionNotify`). Unit-testable without CF runtime.
- Create `packages/presence/src/test/server.test.ts` — unit tests.
- Create `web/src/do/TeamPresence.ts` — thin DO shell around `server.ts`. WS
  hibernation hookup + rate limit.
- Create `web/src/routes/api/presence/$teamId.ts` — WS upgrade route.
- Edit `web/src/router.tsx` (or `web/src/root.tsx`) — mount presence effect
  gated on `activeTeamId`.
- Edit `web/src/routes/units/$unitSlug/$chapterSlug/$lessonSlug.tsx` — `onMount`
  / `onCleanup` emit lesson-enter / lesson-leave.
- Edit `packages/editor/src/Variants/CodeRunner/code-runner-store.tsx` —
  debounced LOC computation + progress send.
- Edit Phase 06's `web/src/do/ProjectSession.ts` — add the `notify-session`
  cross-DO call on start/end (one line each).
- Create `web/src/components/Teams/LiveNowStrip.tsx`.
- Create `web/src/components/Teams/RecentActivityFeed.tsx`.
- Edit `web/src/routes/teams/$teamId/members/$userId.tsx` — mount
  `LiveNowStrip` + `RecentActivityFeed` above the Phase 05 summary.
- Edit `packages/editor/src/Variants/_shared/CodeWorkbenchShell.tsx` —
  `toolbarLeft` optional `<AdminWatchingChip>` composition.
- Create `web/src/components/Teams/AdminWatchingChip.tsx`.
- Edit `pnpm-workspace.yaml` — add `packages/presence`.
- Edit `web/wrangler.jsonc` — `TEAM_PRESENCE` DO binding + migration entry, all
  3 envs.
- i18n: message IDs for _"on {lesson}"_, _"{n} lines"_, _"Admin {name} is
  watching"_, _"{name} entered {lesson}"_, _"Session ended"_, _"Rate-limited"_.

## Verification

1. `pnpm --filter week0-web typecheck` — clean.
2. `pnpm --filter @week0/presence test` — pure state-machine tests:
   - `onMemberMsg({hello})` seeds state + emits `online`.
   - `onMemberMsg({lesson-enter})` updates state + emits `lesson`.
   - `onDisconnect` emits `offline`.
   - `onSessionNotify({start})` sets `activeSessionId` and emits `session-live`.
   - Rate-limit: &gt; 5 msg/s returns `"rate-limited"`.
3. `pnpm --filter week0-web test:e2e` — new spec `team-presence.spec.ts`, three
   Playwright contexts:
   - Admin dashboard open, member A, member B both with the same team as
     `active_team_id`.
   - A navigates through three lessons in &lt; 30 s. Admin receives three
     `lesson` deltas; A's card updates each time within 1 s.
   - B opens a 10-second quiz lesson and leaves. Admin's recent activity feed
     shows `lesson-enter` and `lesson-leave` both within 1 s each.
   - A starts a pair session (Phase 06). Admin's A card gets a **Jump in**
     button within 2 s. Admin clicks it → lands in the same room. A closes the
     tab → button disappears within 2 s; admin's card flips to `offline` within
     5 s.
4. Manual: solo user with `activeTeamId = null` — no WS attempt in the DevTools
   network panel.
5. Manual: DO eviction race — force-recycle the DO mid-session
   (`wrangler tail` + redeploy). Admin page reopens → snapshot repopulates on
   reconnect; no loss of currently-online cards once the next member `hello`
   round completes.
6. Rate-limit smoke: patch the client to send `progress` at 20 Hz for a few
   seconds — server closes the socket with reason `"rate-limited"`. Client
   reconnects and continues at the normal cadence.

## Cost guardrails

- Progress debounce = 10 s (set in client).
- Server rate limit = 5 msg/s burst 10 (set in DO).
- Hibernation on idle (standard CF pattern — don't accidentally hold a
  non-hibernatable reference).
- No D1 writes per message. Presence is memory-only.

At 3,000 members / 500 DAU / 20 teams the two DO classes together cost &lt;
$3/mo; see the master plan at
`.claude/plans/i-m-curious-what-would-toasty-lollipop.md` for the full cost
model.

## Out of scope — deferred

- **Member-to-member presence** ("see who else is on this lesson"). This phase
  is admin-only consumption.
- **Cross-team federated presence** (one view across every team the admin
  touches). Each team is its own DO; a later aggregation view would subscribe to
  multiple sockets.
- **Presence history** (admin scrubs "what did Alice do yesterday?"). Requires
  persistence; Phase 07's history viewer covers per-project edit history only.
- **Mobile / native push notifications** on member transitions.
- **Objectives metric implementation.** Protocol reserves it; detection logic
  needs lesson-meta `objectives: Objective[]` (test-harness pass / specific text
  / etc.) and a per-variant collector. Separate phase.
- **Quiz progress metric implementation.** Same story — protocol reserved, UI
  deferred.
- **Replacing Phase 06's `collab_session` D1 heartbeat** with presence-only
  discovery. The D1 row is cheap and survives DO eviction; keep it for the
  user-facing `/settings/collab` list.
