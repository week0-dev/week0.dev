# ConfirmDialog

- **Source:** packages/ui/src/ConfirmDialog/ConfirmDialog.tsx
- **Story:** packages/ui/src/ConfirmDialog/ConfirmDialog.stories.tsx
- **Public export:** `useConfirm`
- **Variant axis (if any):** `destructive` (`false` | `true`)

> Not a renderable component — a hook that opens a `modal` variant (size `sm`,
> anchor `center`) via `ModalManager`. Frames below are the fully-rendered open
> dialog shell.

## Variants

### default

- **Figma frame label:** `destructive=false`
- **Approximate pixel size:** card ~400 × 160 (size `sm` on the 12×12 grid is 4
  col × 4 row). Overlay has backdrop scrim behind.
- **Copy / text (from `Default` story):**
  - title: "Reset to starter?"
  - description: "Discards every edit and restores the starter files."
  - cancel button label: "Cancel"
  - confirm button label: "Reset"
- **Colors:**
  - backdrop scrim (from ModalManager): literal `rgba(0, 0, 0, 0.6)` — preserve
    as literal
  - card background: `app.background`
  - card border: `app.border` (from ModalManager's `modal` variant
    `border-app-border`)
  - title text: `app.foreground`
  - description text: `app.foregroundMuted`
  - cancel button border: `app.backgroundOffset`
  - cancel button background (idle): transparent
  - cancel button background (hover): `app.backgroundOffset`
  - cancel button text: `app.foreground`
  - confirm button background: `accent.primary` (class `bg-primary`)
  - confirm button border: `accent.primary` (class `border-primary`)
  - confirm button text: `app.background` (class `text-background` — inverted on
    primary fill)
- **Icons / vectors:** none
- **Notes:** card radius 8px (inherited from modal), inner flex column with
  `gap-4`, `p-6`. Buttons sit at bottom-right (`mt-auto justify-end gap-2`),
  radius 4px (`rounded`), padding `px-3 py-1`, `text-xs`. Title is
  `text-base font-semibold tracking-tight`. Description is `text-sm` with 8px
  top margin.

### destructive

- **Figma frame label:** `destructive=true`
- **Approximate pixel size:** same ~400 × 160.
- **Copy / text (from `Destructive` story):**
  - title: "Delete project?"
  - description: "This permanently removes the project. There's no undo."
  - cancel button label: "Cancel"
  - confirm button label: "Delete"
- **Colors:**
  - backdrop scrim: literal `rgba(0, 0, 0, 0.6)` — preserve as literal
  - card background: `app.background`
  - card border: `app.border`
  - title text: `app.foreground`
  - description text: `app.foregroundMuted`
  - cancel button border: `app.backgroundOffset`
  - cancel button background (hover): `app.backgroundOffset`
  - cancel button text: `app.foreground`
  - confirm button border: `accent.danger`
  - confirm button background: `app.backgroundOffset`
  - confirm button text: `accent.danger`
  - confirm hover background: `app.backgroundOffset` (same as idle — no visible
    hover change beyond cursor)
- **Icons / vectors:** none
- **Notes:** destructive variant inverts the primary pattern: instead of a
  filled primary button, it uses a bordered danger button sitting on the same
  background-offset fill as the cancel. This keeps destructive actions visually
  "less inviting" than the filled primary. Same card chrome and layout as
  default.

## Public shape

`useConfirm()` returns `(options: ConfirmOptions) => void`.

`ConfirmOptions`:

- `title` — `string` — dialog heading.
- `description` — `JSX.Element | undefined` — optional body (rendered inside
  `<p>`).
- `confirmLabel` — `string | undefined` — confirm-button text. Default
  `"Confirm"`.
- `cancelLabel` — `string | undefined` — cancel-button text. Default `"Cancel"`.
- `destructive` — `boolean | undefined` — switches confirm button styling to the
  danger variant.
- `onConfirm` — `() => void | Promise<void>` — runs on confirm; dialog closes
  after (even on throw, via `try/finally`).
