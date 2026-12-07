# Vendored solid-color

**Upstream:** https://github.com/xbmlz/solid-color
**Commit:** `debd3c5d4c61e260d69f0fe23242561ec0cd3556`
**License:** MIT (see `COPYING`)

## Scope

Trimmed to the `Google` picker and its direct dependencies:

- `components/google/` — Google picker entrypoint + fields + pointer
- `components/_common/` — shared Hue, Saturation, ColorPicker,
  EditableInput, etc. (used by Google through `withColorPicker`)
- `helpers/` — color math helpers
- `compat.ts`, `types.ts` — the small compatibility layer the package
  ships with

The other picker variants (`alpha`, `chrome`, `circle`, `compact`,
`github`, `material`, `photoshop`, `sketch`, `slider`, `swatches`,
`twitter`, `block`, `hue`) were dropped at vendor time.

## Why vendor

The theme builder (`ThemeBuilder` + `RoleRow`) uses the Google picker
heavily and we want to re-skin it with our palette CSS variables +
Tailwind utilities, treating the picker as a standard component inside
our system rather than a third-party widget with its own styling
conventions. Vendoring keeps the modification surface local and legible.

## Replacement plan

After phase 1 proves the picker UX, either:

1. Upstream the palette-aware styling to xbmlz/solid-color.
2. Replace with a bespoke picker built on native `<input type="color">`
   plus a small HSL wheel component, dropping the dependency entirely.

Until then, no imports from this subtree should escape
`packages/themes/src/`. The rest of the monorepo consumes the picker only
through the top-level `@week0/themes` package exports.

## Re-pulling upstream changes

```sh
git clone --depth 1 https://github.com/xbmlz/solid-color.git /tmp/solid-color
# diff into packages/themes/src/vendored/solid-color/ selectively
# (only the subtree listed in "Scope")
```
