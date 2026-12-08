# Citation

- **Source:** packages/ui/src/Citation/Citation.tsx
- **Story:** packages/ui/src/Citation/Citation.stories.tsx
- **Public export:** `Citation`, `CitationsProvider`, `CitationList`,
  `type CitationData`
- **Variant axis (if any):** none; two sibling surfaces (inline marker + bottom
  list)

## Variants

### inline-marker

- **Figma frame label:** `surface=inline-marker`
- **Approximate pixel size:** auto × line-height (treat as text span)
- **Copy / text (from `Inline` story):**
  - surrounding prose: "FRC was founded in 1992… and has grown to include
    thousands of teams worldwide."
  - marker label: `[1]` (then `[2]` for the second citation in the paragraph)
- **Colors:**
  - marker text (default): `app.foregroundMuted`
  - marker text (hover): `app.foreground`
- **Icons / vectors:** none
- **Notes:** rendered as `<sup><a>[n]</a></sup>` — superscript, inline in a text
  run. Horizontal padding 2px. No underline. Links to `#citation-<n>` anchor in
  the list below.

### citation-list

- **Figma frame label:** `surface=citation-list`
- **Approximate pixel size:** 560 × 160 (2 entries, grows per item)
- **Copy / text (from `Inline` story — two registered citations):**
  - section header: "Citations" (uppercase, letter-spacing wide, 14px,
    weight 600)
  - entry 1 marker: `[1]`
  - entry 1 title (link): "FIRST history" →
    `https://www.firstinspires.org/about/history`
  - entry 1 description: "Timeline of FIRST Robotics Competition from its
    founding."
  - entry 2 marker: `[2]`
  - entry 2 title (link): "FIRST Robotics Competition" →
    `https://www.firstinspires.org/robotics/frc`
  - entry 2 description: (none — omitted when undefined)
- **Colors:**
  - top divider border: `app.border`
  - section header "Citations": `app.foregroundMuted`
  - marker `[n]`: `app.foregroundMuted`
  - entry title link (default): `app.foreground`, underlined with decoration
    color `app.foregroundMuted` (weight 500)
  - entry title link (hover): decoration color `app.foreground`
  - entry description: `app.foregroundMuted`
- **Icons / vectors:** none
- **Notes:** `<section id="citations">` with `margin-top: 20px`,
  `padding-top: 24px`, 1px top border. `<ol>` uses `flex-col gap-3`. Each `<li>`
  is `flex gap-2` with marker column + text column (`flex-col gap-0.5`).
  Description is a `<p>` only rendered when present. `scroll-mt-20` means anchor
  jumps land with 80px of headroom.

## Public shape

### `<Citation>`

Props (name — type — description):

- `href` — `string` — URL the citation points to.
- `title` — `string` — displayed as the link text in the list.
- `description` — `string | undefined` — optional sub-text under the title in
  the list.
- `id` — `string | undefined` — stable dedup id; defaults to
  `slugify(href + "-" + title)`. Duplicates reuse the same number.

### `<CitationsProvider>`

Props:

- `children` — `JSX.Element` — wraps a subtree that may contain `<Citation>` +
  `<CitationList>`. Required ancestor; throws if missing.

### `<CitationList>`

Props: none. Reads the accumulated list from context; renders nothing when
empty.
