# Replay volume — click opens the panel, Ctrl+M mutes our audio

Two volume-UX issues in `packages/editor/src/Panels/ReplayControls.tsx`:

1. **Clicking the volume button currently mutes.** The intent for the button is
   "open the volume slider" — mute should be a deliberate secondary action, not
   the primary click. Today the trigger button has `onClick={onToggleMute}` and
   the HoverCard only opens on hover, so on touch devices users can only
   tap-to-mute with no way to drag the slider.

2. **Ctrl+M should mute our replay audio, not the whole tab.** Some browser / OS
   combos bind Ctrl+M to "mute tab," which nukes everything on the page. We want
   to pre-empt that and toggle only our replay controller's mute state. No
   popover-open side effect — a quiet keyboard-only mute.

## Fixes

### Volume HoverCard — click to open + mute inside

- Pass `trigger="click"` to the volume HoverCard so the button toggles the
  popover instead of hovering it. HoverCard already supports click trigger
  (`packages/ui/src/HoverCard/HoverCard.tsx:12-14, 29`).
- Remove `onClick={onToggleMute}` from the trigger button — the button becomes a
  pure popover trigger. The icon still reflects muted state
  (`SoundIcon ↔ MutedIcon`) so users see current mute from the toolbar even
  without opening the popover.
- Inside the popover content, add a small mute/unmute button on the **left** of
  the slider. Reuse `onToggleMute` and the existing icon swap. This preserves
  the mute action as a deliberate second click rather than a trap for anyone
  trying to drag the slider.

### Ctrl+M → mute our controller

- Register a document-level `keydown` listener inside `onMount`; dispose on
  `onCleanup`.
- Match
  `(e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "m"`.
- Gate on `enabled()` — if no controller is bound, let the browser's own binding
  fire (no hijack on non-recorded lessons).
- When gated-on: `e.preventDefault()`, then `onToggleMute()` against the live
  controller. No popover open side effect — the toolbar icon flips to muted so
  the student still sees the state change.

Because `ReplayControls` can in principle mount multiple times, use a
module-level `Set<ReplayController>` of active instances; the handler acts on
the most-recent entry to avoid cross-firing. In practice we only mount once —
cheap defense.

On Mac, `Cmd+M` typically minimizes the window — the handler matches
`metaKey && m`, so Cmd+M will mute instead. If that proves problematic in
testing, tighten to `ctrlKey && m` only.

## Verification

1. Open a code lesson with a recording.
2. Click the volume button → slider popover opens; audio volume unchanged. Click
   outside → popover closes.
3. With popover open, click the mute button inside → audio mutes; toolbar icon
   flips. Click again → audio unmutes.
4. Drag the slider → audio volume changes without any mute toggle.
5. With popover closed, press Ctrl+M → audio mutes; toolbar icon flips; the
   browser tab mute indicator does _not_ appear. Press Ctrl+M again → audio
   unmutes.
6. On a lesson _without_ a recording → Ctrl+M falls back to browser default
   (nothing hijacked).

## Files

- `packages/editor/src/Panels/ReplayControls.tsx` — the whole change lives here.
- `packages/ui/src/HoverCard/HoverCard.tsx` — no change needed; existing
  `trigger` prop already supports `"click"`.
