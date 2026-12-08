# WpiLibLogo

- **Source:** packages/ui/src/BrandIcons/WpiLibLogo.tsx
- **Story:** none
- **Public export:** `WpiLibLogo`
- **Variant axis (if any):** `size` — default (32px) | large (e.g. 96px)

## Variants

### default

- **Figma frame label:** default
- **Approximate pixel size:** 32 × 32
- **Copy / text:** none (icon)
- **Colors (palette role names, NOT hex):**
  - red glyph halves (`fill="#aa182c"` in source): literal `#aa182c` — preserve
    as literal (WPI brand red; intentionally NOT a palette role)
  - gray glyph halves (`fill="currentColor"`): `app.foreground`
  - background: transparent
- **Icons / vectors:** viewBox `0 0 238.12447 238.12416`. All four paths live
  inside
  `<g transform="matrix(4.4763239,0,0,4.7111031,0.43515434,-262.66882)">`. Four
  polygons, in order:

  ```
  <polygon points="27.71,83.14 24.44,97.67 12.55,97.67 0.04,81.59 12.55,65.51 23.79,65.51 23.79,68.54 14.04,68.54 3.89,81.59 14.04,94.63 22.01,94.63 24.6,83.14" fill="#aa182c"/>
  <polygon points="52.94,81.59 40.44,97.67 29.2,97.67 29.2,94.63 38.95,94.63 49.1,81.59 38.95,68.54 30.99,68.54 28.4,80.04 25.29,80.04 28.56,65.51 40.44,65.51" fill="currentColor"/>
  <polygon points="19.23,91.38 19.04,91.53 15.51,91.53 7.82,81.59 15.51,71.64 19.34,71.64 11.66,81.59" fill="#aa182c"/>
  <polygon points="33.76,91.38 33.96,91.53 37.48,91.53 45.17,81.59 37.48,71.64 33.66,71.64 41.34,81.59" fill="currentColor"/>
  ```

- **Notes:** mark derived from wpilibsuite/branding (CC BY 4.0). Keep WPI red as
  a literal — do NOT convert to `accent.danger`.

### large

- **Figma frame label:** large
- **Approximate pixel size:** 96 × 96
- **Copy / text:** none
- **Colors (palette role names, NOT hex):** same mapping as default
- **Icons / vectors:** same polygons, scaled uniformly
- **Notes:** identical geometry; only the Figma frame size changes.

## Public shape

Props (name — type — description):

- `size` — `number | string` (optional, default 32) — width/height in px (sets
  both)
- `class` — `string` (optional) — forwarded to the `<svg>`
- `title` — `string` (optional, default "WPILib") — aria-label
