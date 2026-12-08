# Info

- **Source:** packages/ui/src/Info/Info.tsx
- **Story:** none
- **Public export:** `Info`
- **Variant axis (if any):** `size` with values `superscript` | `inline`;
  secondary `state` axis `closed` | `open`.

The component is an info-icon button that, on hover/focus, opens a `HoverCard`
popover with an optional small-caps title and prose body.

## Variants

### closed-superscript

- **Figma frame label:** `size=superscript, state=closed`
- **Approximate pixel size:** 0.7em × 0.7em (sized against host text)
- **Copy / text:** none; icon only. (Hidden `aria-label` is the `title` prop, or
  "More info" when absent — in Figma this is accessibility-only, not visible.)
- **Colors:**
  - icon (default): `app.foregroundMuted`
  - icon (hover / focus): `app.foreground`
- **Icons / vectors:** `AiOutlineInfoCircle`, viewBox `0 0 1024 1024`,
  `fill="currentColor"`.
  - Path 1 (outer ring):
    `d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm0 820c-205.4 0-372-166.6-372-372s166.6-372 372-372 372 166.6 372 372-166.6 372-372 372z"`
  - Path 2 (dot + stem):
    `d="M464 336a48 48 0 1 0 96 0 48 48 0 1 0-96 0zm72 112h-48c-4.4 0-8 3.6-8 8v272c0 4.4 3.6 8 8 8h48c4.4 0 8-3.6 8-8V456c0-4.4-3.6-8-8-8z"`
- **Notes:** superscript — the icon is 0.7em of surrounding text and translated
  up by 0.25em so it sits like a footnote marker. Button has no background or
  border; `focus:outline-none`. Inline with the text run.

### closed-inline

- **Figma frame label:** `size=inline, state=closed`
- **Approximate pixel size:** 1em × 1em
- **Copy / text:** none; icon only.
- **Colors:** same as `closed-superscript`.
- **Icons / vectors:** same `AiOutlineInfoCircle` paths as above.
- **Notes:** icon is 1em of surrounding text, no vertical translate. Use for
  toolbars, legends, standalone hint triggers — anywhere the trigger isn't
  sitting in prose.

### open-popover

- **Figma frame label:** `state=open`
- **Approximate pixel size:** panel 240 × 72 (max-width 320)
- **Copy / text (plausible, mirrors the `HoverCard` RichContent pattern):**
  - small-caps title (optional, rendered only when `title` prop present): e.g.
    "Definition" (11px, weight 600, uppercase, letter-spacing wide)
  - body: caller-supplied children — use filler, e.g. "A hover popover that
    portals to document.body so it never clips."
- **Colors:**
  - panel background: `app.background`
  - panel border: `app.border`
  - title text: `app.foregroundMuted`
  - body text: `app.foregroundMuted`
  - panel shadow: literal `rgba(0,0,0,0.12)` — **preserve as literal**
    (chrome-only)
- **Icons / vectors:** none inside panel; the trigger icon stays rendered
  underneath in its superscript/inline position.
- **Notes:** panel placement defaults to `top`, 8px offset. 4px radius, 12px
  horizontal / 8px vertical padding. Non-interactive hover popover (opens on
  mouseenter/focus).

## Public shape

Props (name — type — description):

- `title` — `string | undefined` — small-caps header inside the popover; also
  used as the button `aria-label`. Omit to hide the header (and fall back to
  `aria-label="More info"`).
- `children` — `JSX.Element` — popover body content.
- `size` — `"superscript" | "inline" | undefined` — trigger icon sizing; default
  `"superscript"`.
