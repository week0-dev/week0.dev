# ModalManager

- **Source:** packages/ui/src/ModalManager/ModalManager.tsx
- **Story:** packages/ui/src/ModalManager/ModalManager.stories.tsx
- **Public export:** `ModalManagerProvider` (alias `ModalProvider`), `useModal`,
  `showModal`, `showPanel`, `closeModal`
- **Variant axis (if any):** `variant` with values `modal` | `panel` | `bare`;
  cross with `size` `sm` | `md` | `lg` | `xl` | `full`

> ModalManager isn't a leaf component — it's an overlay host that renders a
> shell around arbitrary content. The frames below are static renderings of what
> the open shell looks like for the two documented sizes (md + lg) crossed with
> the three variants.

The overlay grid: full viewport, offset from the top by `--topbar-h` (defaults
to 3.5rem / 56px). The grid is 12 columns × 12 rows with 16px (`p-4`) padding
around it. Content frame placement uses:

| size | col/row span |
| ---- | ------------ |
| sm   | 4            |
| md   | 6            |
| lg   | 8            |
| xl   | 10           |
| full | 12           |

With `anchor: "center"` the frame is centered on both axes.

## Variants

### modal-md

- **Figma frame label:** `variant=modal, size=md`
- **Approximate pixel size:** viewport 1280 × 720; content frame ~640 × 300,
  centered below a 56px top-bar inset.
- **Copy / text:** placeholder content (e.g. heading "Main content", paragraph
  of muted copy — the overlay is a host; copy comes from the caller).
- **Colors:**
  - backdrop scrim: literal `rgba(0, 0, 0, 0.6)` — preserve as literal (explicit
    comment in source: not a palette role, "always dark")
  - content card background: `app.background`
  - content card border: `app.border` (from class `border-app-border`)
  - content text: `app.foreground`
- **Icons / vectors:** none
- **Notes:** rounded 8px (`rounded-lg`). Box-shadow: literal
  `0 25px 50px -12px rgba(0,0,0,0.6), 0 10px 20px -5px rgba(0,0,0,0.4)` —
  preserve as literal (depth cue, not palette role). Overlay root sits at
  `z-index: 40`. Content clips overflow (`min-h-0 overflow-hidden`) with inner
  scroll area.

### modal-lg

- **Figma frame label:** `variant=modal, size=lg`
- **Approximate pixel size:** viewport 1280 × 720; content frame spans 8 columns
  × 8 rows (~800 × 400), centered.
- **Copy / text:** placeholder content.
- **Colors:** same as modal-md (backdrop literal rgba, card `app.background`,
  border `app.border`, text `app.foreground`).
- **Icons / vectors:** none
- **Notes:** identical chrome to modal-md, larger footprint. Same shadow + scrim
  literals.

### panel-md

- **Figma frame label:** `variant=panel, size=md`
- **Approximate pixel size:** viewport 1280 × 720; content frame ~640 × 300.
  Default anchor from `showPanel` is `top-end` (cols 7–13, rows 1–7 for size
  md).
- **Copy / text:** placeholder.
- **Colors:**
  - no backdrop (content floats directly over the page)
  - card background: `app.background`
  - card border: `app.border`
  - card text: `app.foreground`
- **Icons / vectors:** none
- **Notes:** rounded 8px. Box-shadow literal `0 10px 15px -3px rgba(0,0,0,0.3)`
  — softer than modal's lift. No scrim rendered. In Figma, show the frame with a
  visible page underneath.

### panel-lg

- **Figma frame label:** `variant=panel, size=lg`
- **Approximate pixel size:** viewport 1280 × 720; content ~800 × 400 anchored
  top-end.
- **Copy / text:** placeholder.
- **Colors:** same as panel-md.
- **Icons / vectors:** none
- **Notes:** larger footprint; same chrome.

### bare-md

- **Figma frame label:** `variant=bare, size=md`
- **Approximate pixel size:** viewport 1280 × 720; content frame ~640 × 300,
  centered.
- **Copy / text:** placeholder.
- **Colors:**
  - no backdrop by default (can opt in via `backdrop: true`, which would use the
    literal `rgba(0,0,0,0.6)` scrim).
  - no card chrome whatsoever — no background, no border, no shadow. Content is
    responsible for its own skin.
- **Icons / vectors:** none
- **Notes:** `VARIANT_CLASSES.bare` is empty string; `STRUCTURAL_SHADOW.bare` is
  `undefined`. The grid cell still clips overflow and provides the scroll
  container.

### bare-lg

- **Figma frame label:** `variant=bare, size=lg`
- **Approximate pixel size:** viewport 1280 × 720; content ~800 × 400 centered.
- **Copy / text:** placeholder.
- **Colors:** same as bare-md (no chrome).
- **Icons / vectors:** none
- **Notes:** same as bare-md, larger footprint.

## Public shape

Props / API (name — type — description):

- `ModalManagerProvider({ children })` —
  `(props: { children: JSX.Element }) => JSX.Element` — wraps the app; exposes
  the modal context and renders the overlay host.
- `useModal()` — hook returning `{ open, toggle, close, isOpen }`.
- `showModal(render, options?)` — opens a modal (defaults: `variant: "modal"`,
  `anchor: "center"`, `size: "md"`); returns a close function.
- `showPanel(render, options?)` — opens a panel (defaults: `variant: "panel"`,
  `anchor: "top-end"`, `size: "md"`); returns a close function.
- `closeModal()` — dismisses any open overlay.

`OverlayOptions`:

- `variant` — `"modal" | "panel" | "bare"` — visual style.
- `size` — `"sm" | "md" | "lg" | "xl" | "full"` — column/row span on the 12×12
  grid.
- `anchor` — one of
  `center | top | top-start | top-end | bottom | bottom-start | bottom-end | start | end`.
- `placement` — explicit `{ colStart, colEnd, rowStart, rowEnd }` 1-indexed,
  end-exclusive; overrides size+anchor.
- `backdrop` — `boolean` — dim scrim. Defaults: `true` for modal, `false`
  otherwise. Modals always force `true`.
- `dismissOnBackdrop` — `boolean` — click outside closes. Default `true`.
- `dismissOnEscape` — `boolean` — Escape closes. Default `true`.
- `onClose` — `() => void` — fires after close.
