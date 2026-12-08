# ActionsMenu

- **Source:** packages/ui/src/ActionsMenu/ActionsMenu.tsx
- **Story:** packages/ui/src/ActionsMenu/ActionsMenu.stories.tsx
- **Public export:** `ActionsMenu`
- **Variant axis (if any):** `state` with values `closed` | `open-2-items` |
  `open-3-items-icons` | `open-with-disabled-item`

## Variants

### closed

- **Figma frame label:** `state=closed`
- **Approximate pixel size:** 20 × 20 (trigger only)
- **Copy / text:**
  - none; icon-only trigger. `aria-label` text defaults to "More actions".
- **Colors (palette role names, NOT hex):**
  - trigger foreground (idle): `app.foregroundMuted`
  - trigger foreground (hover): `app.foreground`
  - trigger background (hover): `app.backgroundOffset`
  - trigger background (idle): transparent (no fill)
- **Icons / vectors:** Material Design "more_vert" (three vertical dots). From
  `solid-icons/md/MdFillMore_vert`. Render a 3-dot vertical stack centered in a
  20×20 square, 4px radius.
- **Notes:** `inline-flex h-5 w-5 items-center justify-center rounded`. Trigger
  sits inline; relative-positioned parent.

### open-2-items

- **Figma frame label:** `state=open-2-items`
- **Approximate pixel size:** trigger 20 × 20, menu ~180 × 56 (floating,
  anchored 4px below trigger bottom-right)
- **Copy / text (from `Default` story):**
  - item 1 label: "Reset to starter"
  - item 2 label: "Export"
- **Colors:**
  - menu background: `app.background`
  - menu border: `app.backgroundOffset` (border acts as subtle divider; palette
    role is "background offset" by naming)
  - menu item text (idle): `app.foreground`
  - menu item background (hover): `app.backgroundOffset`
  - drop shadow: literal rgba (`shadow-lg`) — preserve as literal black shadow,
    not a palette role
- **Icons / vectors:** none (no icons on items in this variant)
- **Notes:** `min-width: 180px`, radius 6px, `py-1` (4px vertical padding on
  menu), each item `px-3 py-1.5` (12px/6px), `text-xs` (12px). Items render as
  full-width buttons. Menu is portaled with `position: fixed`, `z-index: 50`.

### open-3-items-icons

- **Figma frame label:** `state=open-3-items-icons`
- **Approximate pixel size:** trigger 20 × 20, menu ~180 × 80
- **Copy / text (from `WithIcons` story):**
  - item 1: "Reset to starter" + reload icon
  - item 2: "Export" + export icon
  - item 3: "Delete project" + trash icon
- **Colors:**
  - menu background: `app.background`
  - menu border: `app.backgroundOffset`
  - item text: `app.foreground`
  - item hover background: `app.backgroundOffset`
  - item icon color: `app.foregroundSubtle`
- **Icons / vectors:** three outline icons from `solid-icons/ai`:
  - reload — curved arrow circle (`AiOutlineReload`)
  - export — arrow leaving a box (`AiOutlineExport`)
  - delete — trash can (`AiOutlineDelete`) Each icon is rendered inside a 14×14
    (`h-3.5 w-3.5`) inline-flex container. No SVG `d="..."` found in source
    (icons come from a library).
- **Notes:** items use `gap-2` (8px) between icon and label. Icon wrapper is
  `inline-flex h-3.5 w-3.5 items-center justify-center text-foreground-subtle`.

### open-with-disabled-item

- **Figma frame label:** `state=open-with-disabled`
- **Approximate pixel size:** trigger 20 × 20, menu ~180 × 56
- **Copy / text (from `WithDisabledItem` story):**
  - item 1: "Available action"
  - item 2 (disabled): "Not yet implemented"
- **Colors:**
  - menu background: `app.background`
  - menu border: `app.backgroundOffset`
  - item text (enabled): `app.foreground`
  - item text (disabled): `app.foreground` at 50% opacity (per
    `disabled:opacity-50`)
  - hover background: `app.backgroundOffset` (does not apply to disabled)
- **Icons / vectors:** none
- **Notes:** disabled item uses
  `disabled:cursor-not-allowed disabled:opacity-50`. Render second row at 50%
  alpha, no hover affordance.

## Public shape

Props (name — type — description):

- `items` — `ActionsMenuItem[]` — menu entries; each has `id`, `label`, optional
  `icon` (JSX), optional `disabled`, and a `run()` callback.
- `label` — `string | undefined` — `aria-label` for the trigger button. Defaults
  to "More actions".
