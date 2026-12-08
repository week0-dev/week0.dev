# LoremIpsum

- **Source:** packages/ui/src/LoremIpsum/LoremIpsum.tsx
- **Story:** packages/ui/src/LoremIpsum/LoremIpsum.stories.tsx
- **Public export:** `LoremIpsum`
- **Variant axis (if any):** `paragraphs` count — one | three | default (all
  paragraphs in `LoremIpsum.md`, ~14)

## Variants

### one

- **Figma frame label:** one
- **Approximate pixel size:** 640 × 160
- **Copy / text:**
  - lead paragraph (always rendered first):
    `This content has yet to be filled out. For the time being, we will use Lorem Ipsum.`
    — the words "Lorem Ipsum" are a hyperlink.
  - 1 lorem paragraph:
    `Lorem ipsum dolor sit amet, consectetur adipiscing elit. Fusce dignissim posuere leo eget interdum...`
    (first paragraph from `LoremIpsum.md`)
- **Colors (palette role names, NOT hex):**
  - body text: `app.foreground` (inherited)
  - "Lorem Ipsum" link: `accent.primary`
- **Icons / vectors:** none
- **Notes:** rendered as a sequence of `<p>` elements; no outer container
  styling. Link target is `https://www.lipsum.com/` (new tab). Inherits prose
  typography from the surrounding page.

### three

- **Figma frame label:** three
- **Approximate pixel size:** 640 × 480
- **Copy / text:** same lead paragraph + first 3 lorem paragraphs from
  `LoremIpsum.md`.
- **Colors (palette role names, NOT hex):** same as one
- **Icons / vectors:** none
- **Notes:** same structure, more paragraphs.

### default

- **Figma frame label:** default
- **Approximate pixel size:** 640 × ~2200 (14 paragraphs)
- **Copy / text:** lead paragraph + every paragraph in
  `packages/ui/src/LoremIpsum/LoremIpsum.md`.
- **Colors (palette role names, NOT hex):** same as one
- **Icons / vectors:** none
- **Notes:** when no `paragraphs` prop is passed, renders all lorem paragraphs
  from the source markdown.

## Public shape

Props (name — type — description):

- `paragraphs` — `number` (optional) — cap on how many lorem paragraphs to
  render (clamped to the number available in `LoremIpsum.md`). The lead "content
  has yet to be filled out" paragraph always renders.
