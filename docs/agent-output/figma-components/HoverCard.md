# HoverCard

- **Source:** packages/ui/src/HoverCard/HoverCard.tsx
- **Story:** packages/ui/src/HoverCard/HoverCard.stories.tsx
- **Public export:** `HoverCard` (type `HoverCardProps`)
- **Variant axis (if any):** `state` with values `closed` | `open`. Secondary
  illustrative axis for story coverage: `content=default` | `content=rich`.

Runtime notes: trigger is any element the caller passes in via render-prop. The
popover is portalled into `<body>` with Tippy.js, 8px offset from the trigger,
flips/shifts to stay in-viewport. No arrow. In click mode the popover is
interactive and dismisses on outside click or Escape.

## Variants

### closed-default

- **Figma frame label:** `state=closed, trigger=button`
- **Approximate pixel size:** 112 × 34 (trigger only)
- **Copy / text (from `Default` story):**
  - trigger button label: "Hover me"
- **Colors:**
  - trigger border: `app.backgroundOffset`
  - trigger text: `app.foreground`
  - trigger hover background: `app.backgroundOffset`
- **Icons / vectors:** none
- **Notes:** `<button type="button">`, 4px radius, 12px horizontal / 6px
  vertical padding, 14px text. Only the trigger is visible when closed — nothing
  is rendered in the DOM for the panel.

### open-rich

- **Figma frame label:** `state=open, content=rich`
- **Approximate pixel size:** trigger width + panel 240 × 72 (max-width `xs` ≈
  320px)
- **Copy / text (from `RichContent` story):**
  - trigger: "hover card" (dotted-underlined inline span)
  - panel label (small caps): "Definition"
  - panel body: "A hover popover that portals to document.body so it never
    clips."
- **Colors:**
  - trigger text: `app.foreground`; underline decoration-dotted with underline
    color `app.foreground`
  - panel background: `app.background`
  - panel border: `app.border`
  - panel body text: `app.foregroundMuted`
  - small-caps label text: `app.foregroundMuted`
  - panel shadow: literal `rgba(0,0,0,0.12)` drop shadow — **preserve as
    literal** (Tailwind `shadow-lg`, chrome-only not palette-tracking)
- **Icons / vectors:** none
- **Notes:** panel has 4px radius, 12px horizontal / 8px vertical padding, 12px
  text (`text-xs`), `line-height: snug`, max-width 320px. Left-aligned. Label
  row is uppercase, weight 600, letter-spacing wide, 11px, `margin-bottom: 4px`.
  In Figma place the panel 8px above the trigger (default placement `top`); for
  the rich story place it to the right (`placement="right"`).

## Public shape

Props (name — type — description):

- `children` — `(ref: (el: HTMLElement) => void) => JSX.Element` — render-prop
  receiving a `ref` setter; the caller renders whatever trigger they want and
  attaches the ref to the element Tippy should anchor on.
- `content` — `(close: () => void) => JSX.Element` — render-prop for the popover
  body; receives a `close()` callback to dismiss programmatically.
- `placement` — `Placement | undefined` — Tippy placement (`top`, `right`,
  `bottom`, `left`, …). Default `"top"`.
- `interactive` — `boolean | undefined` — allow pointer events inside the panel.
  Default `false` (ignored when `trigger` is `"click"`, which forces
  interactive).
- `trigger` — `"hover" | "click" | undefined` — `"hover"` opens on
  mouseenter/focus (default); `"click"` toggles on click, closes on outside
  click or Escape.
