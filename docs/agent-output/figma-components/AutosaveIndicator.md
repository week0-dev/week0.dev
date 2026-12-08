# AutosaveIndicator

- **Source:** packages/ui/src/AutosaveIndicator/AutosaveIndicator.tsx
- **Story:** packages/ui/src/AutosaveIndicator/AutosaveIndicator.stories.tsx
- **Public export:** `AutosaveIndicator`
- **Variant axis (if any):** derived `state` with values `idle` | `saving` |
  `saved` (computed from `savedAt` + `dirtyAt` timestamps)

## Variants

### idle

- **Figma frame label:** idle
- **Approximate pixel size:** ~128 × 14 (small inline pill; 11px text + 6px
  dot + 6px gap)
- **Copy / text:**
  - label: "Waiting for change"
- **Colors (palette role names, NOT hex):**
  - dot fill: `app.foregroundSubtle`
  - text: `app.foregroundMuted`
- **Icons / vectors:** none (dot is a 6×6 filled circle:
  `h-1.5 w-1.5 rounded-full`)
- **Notes:** triggered when both `savedAt` and `dirtyAt` are null. Horizontal
  flex row, `gap-1.5`, `items-center`. Text is `text-[11px]`.

### saving

- **Figma frame label:** saving
- **Approximate pixel size:** ~56 × 14
- **Copy / text:**
  - label: "Saving…" (uses the horizontal-ellipsis char `…`, not three periods)
- **Colors (palette role names, NOT hex):**
  - dot fill: `app.foregroundMuted`
  - text: `app.foregroundMuted`
- **Icons / vectors:** none (6×6 filled circle)
- **Notes:** dot has `animate-pulse` (Tailwind's opacity 1→.5→1 loop, ~2s).
  Represent in Figma as a single static dot; call out the pulse animation in
  component docs. Triggered when
  `dirtyAt != null && (savedAt == null || dirtyAt > savedAt)`.

### saved

- **Figma frame label:** saved
- **Approximate pixel size:** ~48 × 14
- **Copy / text:**
  - label: "Saved"
- **Colors (palette role names, NOT hex):**
  - dot fill: `diagnostic.successForeground`
  - text: `diagnostic.successForeground`
- **Icons / vectors:** none (6×6 filled circle)
- **Notes:** triggered when there's been no write since the last save
  (`dirtyAt == null` or `dirtyAt <= savedAt`). This is the only state where text
  color changes from muted gray to green.

## Public shape

Props (name — type — description):

- `savedAt` — `number | null` — epoch ms of the last successful save
- `dirtyAt` — `number | null` — epoch ms of the last local edit

Both props together derive the visible state; neither is shown as text — the
component only renders the derived label.
