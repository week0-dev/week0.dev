# Phase 1 — `@week0/themes` (consolidate palette + selection UI)

## Context

Refines `docs/agent-output/plans/01-theme.md` with the new specifics the user
called out:

- **JSON-first theme files** under `packages/themes/themes/`
  (`monokai-dark.json`, `one-dark.json`, …). Treat themes as data, not code;
  nested directory keeps package metadata and configs separate from palette
  data.
- **Dynamic colors through Tailwind** via
  `@theme { --color-foo: var(--palette-foo); }`. Tailwind v4 auto-generates
  `bg-foo` / `text-foo` utilities from every `--color-*` in the `@theme` block.
- **Non-component consumers** — Chart.js (`LanguageUsageGraph`), Prism (prose
  code blocks), `prose.css` — already read `--color-*` via `getComputedStyle`.
  Keep those names as aliases to palette vars; those consumers keep working
  unchanged.
- **Monaco fork resolved as a no.** Audit found zero customization that would
  require patching Monaco; `defineTheme()` carries everything we need.
- **Shared picker UI**: `<ThemePickerButton>` (paintbrush icon in TopBar, to the
  right of the light/dark toggle), modal + inline picker component — all shared
  between the TopBar and the Settings page, not duplicated.
- **Favorites**: user picks a favorite light theme and a favorite dark theme.
  The light/dark toggle cycles between those two, not between fixed Monaco `vs`
  / `vs-dark`.
- **Optimistic updates.** Selecting a theme applies colors instantly via the
  `[data-palette]` attribute; server-fn confirmation happens in the background.
  Failure reverts + toasts.

**Phase 1's integration surface is intentionally narrow.** It ships the package,
the selection UX, TopBar + Settings wiring, and replaces the current theming
engine (`monaco-themes.ts`, `MonacoPrismStyle.tsx`, `styles.css` palette).
Existing components keep rendering through the `--color-*` aliases unchanged —
no sweeping migration this phase.

## Package layout

```
packages/themes/
├── package.json                  // @week0/themes
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts              // node env — emitter + importer tests
├── vitest.browser.config.ts      // story + picker UI tests
├── .storybook/{main.ts,preview.tsx}
├── playwright.config.ts
├── src/
│   ├── types.ts                  // PaletteRole, Palette, ThemeMeta, ThemeKind
│   ├── catalog.ts                // import.meta.glob("../themes/*.json") → registered Theme[]
│   ├── importer.ts               // importFromVscodeJson(json): Palette
│   ├── emitters/
│   │   ├── css.ts                // buildCssVars(palette) → "--palette-foo: #..."
│   │   ├── monaco.ts             // buildMonacoTheme(palette) → IStandaloneThemeData
│   │   └── prism.ts              // buildPrismCss(palette) → string (one-shot)
│   ├── components/
│   │   ├── ThemePicker.tsx       // the picker body (swatches, favorites editor) — shared
│   │   ├── ThemePickerModal.tsx  // modal wrapper with backdrop + focus trap
│   │   ├── ThemePickerButton.tsx // paintbrush-icon button that opens the modal
│   │   ├── ThemeSwatch.tsx       // one swatch preview (chrome + editor + token strip)
│   │   ├── FavoriteSlot.tsx      // the "set favorite light/dark" toggle
│   │   └── *.module.css          // backdrop, hover transitions, swatch borders
│   ├── applyPalette.ts           // DOM side-effect: write --palette-* vars + [data-palette]
│   ├── createThemeSignal.ts      // reactive ActiveTheme signal, MutationObserver-backed
│   ├── storybook.ts              // themeGlobalType + themeDecorator for .storybook/preview
│   ├── builder/
│   │   ├── ThemeBuilder.tsx      // whole-page builder body
│   │   ├── RoleEditor.tsx        // scrollable list of RoleRow
│   │   ├── RoleRow.tsx           // one role: label + solid-color picker + hex input + swatch
│   │   ├── MetaFields.tsx        // name/kind/monacoBase inputs
│   │   ├── BuilderActions.tsx    // Save / Export / Revert / Load JSON
│   │   ├── BuilderPreview.tsx    // live preview using workingPalette
│   │   └── *.stories.tsx
│   ├── vendored/
│   │   └── solid-color/          // Google picker + its deps only, from xbmlz/solid-color
│   │       ├── COPYING           // upstream MIT
│   │       ├── VERSION.md        // upstream SHA + trimmed-scope note + replacement plan
│   │       ├── components/
│   │       │   └── google/
│   │       └── common/           // hue slider, saturation square, hex/rgb input shared by Google
│   └── index.ts                  // public API
├── stories/
│   ├── ThemePicker.stories.tsx
│   ├── Palette.stories.tsx       // chrome+editor+prose preview per theme
│   └── ImportVscode.stories.tsx  // paste-a-VS-Code-JSON live preview
├── test/
│   ├── emitters.test.ts          // snapshot CSS/Monaco/Prism outputs
│   ├── importer.test.ts          // snapshot a few real VS Code theme JSONs → Palette
│   └── catalog.test.ts           // glob loading, duplicate id detection
├── e2e/
│   └── picker-flow.spec.ts       // open modal, pick theme, close, verify DOM reflects it
│
└── themes/
    ├── vscode-light.json
    ├── vscode-dark.json
    ├── monokai-dark.json
    ├── one-dark.json
    ├── github-light.json
    ├── github-dark.json
    ├── solarized-light.json
    └── night-owl.json
```

**JSON files under `packages/themes/themes/`** — one subdirectory so data stays
separate from package metadata and configs. `catalog.ts` uses
`import.meta.glob("../themes/*.json", { eager: true })` relative to `src/` so
Vite statically includes them.

## Palette types + roles

```ts
export type PaletteRole =
  // Chrome (app-level, outside the editor rectangle)
  | "app.background"
  | "app.backgroundOffset"
  | "app.foreground"
  | "app.foregroundMuted"
  | "app.foregroundSubtle"
  | "app.border"
  | "accent.primary"
  | "accent.danger"
  // Editor surface (inside Monaco)
  | "editor.background"
  | "editor.foreground"
  | "editor.selectionBackground"
  | "editor.lineHighlight"
  | "editor.cursorColor"
  // Diagnostics (shared: Problems panel chip + Monaco inline underline)
  | "diagnostic.errorForeground"
  | "diagnostic.warningForeground"
  | "diagnostic.infoForeground"
  | "diagnostic.hintForeground"
  // Syntax tokens (shared: Monaco rules + Prism in prose)
  | "token.keyword"
  | "token.string"
  | "token.number"
  | "token.comment"
  | "token.function"
  | "token.type"
  | "token.variable"
  | "token.operator";

export type Palette = Record<PaletteRole, string>;

export type ThemeKind = "light" | "dark" | "high-contrast";

export type ThemeMeta = {
  id: string; // "monokai-dark" — matches filename stem
  name: string; // "Monokai Dark" — display name
  kind: ThemeKind;
  source?: "vscode" | "owner" | "community";
  monacoBase: "vs" | "vs-dark" | "hc-black" | "hc-light";
};

export type Theme = { meta: ThemeMeta; palette: Palette };
```

**Role name in CSS vars:** dots become dashes (`editor.background` →
`--palette-editor-background`). Only valid-identifier form in CSS.

## Theme JSON format

One JSON per theme, matching VS Code's `color-theme.json` shape where the keys
overlap — import from VS Code zero-friction, author new themes in the same
shape:

```json
{
  "name": "Monokai Dark",
  "kind": "dark",
  "monacoBase": "vs-dark",
  "colors": {
    "editor.background": "#272822",
    "editor.foreground": "#f8f8f2",
    "app.background": "#1e1f1c",
    "accent.primary": "#f92672",
    "diagnostic.errorForeground": "#f92672",
    "diagnostic.warningForeground": "#e6db74"
  },
  "tokenColors": [
    { "scope": "keyword", "settings": { "foreground": "#f92672" } },
    { "scope": "string", "settings": { "foreground": "#e6db74" } }
  ]
}
```

- `id` derived from the filename stem (no need to repeat).
- `colors.*` keys that match our `PaletteRole` names populate directly.
- `tokenColors[]` entries map by scope → our `token.*` roles via a small
  canonical-scope dictionary (`keyword` → `token.keyword`, `string` →
  `token.string`, …).
- `importer.ts` handles both our custom keys AND verbatim-imported VS Code JSON
  (which uses `editor.background` as a flat key — same shape).

## Importer

`importFromVscodeJson(json): Palette` reads VS Code color-theme JSON:

- `colors["editor.background"]` → `palette["editor.background"]`.
- `colors["editorBackground"]` (camelCase variant some themes use) — normalize.
- `tokenColors[]` scoped rules — map to `token.*` by scope prefix; take the
  first match.
- Chrome roles (`app.*`) that VS Code doesn't declare are **derived with
  per-role fallbacks**:
  - `app.background` ← `editor.background` darkened 4%.
  - `app.foreground` ← `editor.foreground`.
  - `app.border` ← mix(`app.background`, `app.foreground`, 15%).
  - `accent.primary` ← `activityBar.activeBorder` ?? `editor.lineHighlight` ??
    fallback.
- Authors can override the derived values by writing them explicitly in the
  JSON.

## Emitters — one palette, three outputs

**`buildCssVars(palette): string`** → emits `--palette-<role>: <hex>` lines.
Caller wraps in `:root[data-palette="<id>"] { … }`.

**`buildMonacoTheme(palette): IStandaloneThemeData`** →
`{ base: palette.meta.monacoBase, inherit: true, rules: [{token: "keyword", foreground: palette["token.keyword"].slice(1)}, …], colors: {"editor.background": palette["editor.background"], …} }`.
Monaco wants hex without `#` in `rules[].foreground` but with `#` in `colors.*`
— emitter handles the quirk.

**`buildPrismCss(palette): string`** → the one-time static Prism stylesheet.
Replaces both `packages/editor/src/Mdx/prism-theme.css` (which already uses
`--color-*`) and the runtime-generated CSS inside `MonacoPrismStyle.tsx`.
Emitted output references `--color-token-*` vars, not inline hex — so it only
needs to run **once per theme definition** at build time; palette switches only
change the variables.

## Tailwind integration — dynamic colors

Tailwind v4's `@theme { --color-* }` block drives utility generation. Current
`web/src/styles.css` hand-rolls:

```css
@theme {
  --color-primary: light-dark(#121212, #fffbfc);
  --color-background: light-dark(#f6f3f4, #121212);
  …
}
```

After phase 1, `styles.css` points at palette vars with legacy aliases
preserved:

```css
@import "@week0/themes/tailwind.css"; /* emits all --color-* bindings */

@theme {
  /* Legacy aliases — existing components use these utility names today;
   * we don't rewrite every file right now. */
  --color-primary: var(--palette-app-foreground);
  --color-background: var(--palette-app-background);
  --color-background-offset: var(--palette-app-backgroundOffset);
  --color-foreground-muted: var(--palette-app-foregroundMuted);
  --color-foreground-subtle: var(--palette-app-foregroundSubtle);
  --color-red: var(--palette-diagnostic-errorForeground);
  --color-blue: var(--palette-accent-primary);
  --color-green: var(--palette-diagnostic-infoForeground);

  /* New role names available as utilities: bg-editor-background, text-token-keyword, etc. */
  --color-editor-background: var(--palette-editor-background);
  --color-editor-foreground: var(--palette-editor-foreground);
  --color-token-keyword: var(--palette-token-keyword);
  --color-token-string: var(--palette-token-string);
  --color-token-comment: var(--palette-token-comment);
  --color-diagnostic-error: var(--palette-diagnostic-errorForeground);
  --color-diagnostic-warning: var(--palette-diagnostic-warningForeground);
  /* …one line per role we want to surface as a Tailwind utility… */
}
```

**Palette layer** (written to `<html>` at runtime by `applyPalette()`):

```css
:root[data-palette="monokai-dark"] {
  --palette-editor-background: #272822;
  --palette-editor-foreground: #f8f8f2;
  --palette-app-background: #1e1f1c;
  …
}
```

Switching `[data-palette]` → cascade updates every `--palette-*` → every
`--color-*` alias → every `bg-primary`/`text-primary`/etc. re-rasterizes. No
reload, no component re-render required.

**Dots stay in CSS vars as dashes** but **Tailwind utility names use the dashed
form too** (`bg-editor-background`, `text-diagnostic-error`). The role catalog
documents both (role id with dots for API clarity; CSS var + utility name with
dashes).

**Chart.js / LanguageUsageGraph:** unchanged. It reads `--color-red` /
`--color-background-offset` / etc. via `getComputedStyle`; those vars resolve
through the aliases to palette values. Theme switch triggers its existing
DOM-mutation observer and Chart.js re-renders with new colors.

## Selection state + favorites

Database schema additions (`packages/db/src/schema/users.ts`):

```ts
user_config:
  + favoriteLightTheme: text (nullable, default "vscode-light")
  + favoriteDarkTheme:  text (nullable, default "vscode-dark")
```

`monacoTheme` (existing column) is repurposed as "the currently applied palette
id." If null, the effective palette is
`effectiveTheme() === "light" ? favoriteLightTheme : favoriteDarkTheme`.

`useTheme()` grows:

```ts
{
  effectiveTheme: () => "light" | "dark",           // existing
  activePaletteId: () => string,                     // resolved palette id (fav or explicit)
  favoriteLight: () => string,
  favoriteDark:  () => string,
}
```

**Toggle semantics** (new):

- `ThemeToggle` cycles between `favoriteLight` and `favoriteDark` — not between
  arbitrary `vs` / `vs-dark`.
- Opening the picker → user selects any theme → that theme becomes `monacoTheme`
  (explicit). A "Set as favorite for this mode" button on each theme in the
  picker replaces the current `favoriteLight` / `favoriteDark` for that mode.
- If the user picks a dark theme that is already `favoriteDark`, `monacoTheme`
  is cleared (back to auto-track).

## Optimistic updates

Server round-trips are slow enough to be jarring for a color change. Apply
instantly via DOM, confirm on the server after.

Flow:

1. User clicks toggle / picks a theme.
2. Client immediately calls `applyPalette(nextId)` → sets
   `[data-palette=nextId]` on `<html>` + installs that theme's CSS vars + calls
   `monaco.editor.setTheme(nextId)`.
3. Solid-reactive signal `optimisticPaletteId()` returns `nextId`;
   `activePaletteId()` prefers it over the server value.
4. Server fn `setPalette({id})` fires in background.
5. On success: `router.invalidate()` syncs the session; `optimisticPaletteId`
   stays coherent (server now agrees).
6. On failure: revert `applyPalette` to the last-known-good server value; show
   toast; clear `optimisticPaletteId`.

Implementation lives in `packages/themes/src/applyPalette.ts` + a thin
`createThemeSync()` hook in `@week0/db`'s context. The hook returns
`{activePaletteId, setPaletteOptimistic, favorites, setFavorite}`.

## Shared selection components

All in `packages/themes/src/components/`, consumed by both TopBar and Settings.

- **`<ThemePickerButton icon="paintbrush" />`** — the chrome button. Renders a
  `TbPaint` (or `BsPaletteFill`, final icon chosen at impl) icon, opens
  `<ThemePickerModal>` on click. Sits to the right of `<ThemeToggle>` in the
  TopBar.
- **`<ThemePickerModal>`** — modal shell (reuses `@week0/ui`'s `ModalProvider`),
  wraps `<ThemePicker>`.
- **`<ThemePicker favorites compact?>`** — the picker body. Grid of
  `<ThemeSwatch>` cards grouped by `kind`. Clicking a swatch:
  - Previews on hover (optimistic-apply with revert on unhover).
  - On click: applies + closes modal; keyboard variant with checkmark for "set
    as favorite for this kind."
  - Current favorites get a star badge.
- **`<ThemeSwatch theme>`** — one card. Renders a horizontal strip: chrome bg,
  editor bg + a short token-colored code snippet ("public class Main {…}"),
  accent pip, diagnostic pip. Pure preview, uses palette values directly for
  correct rendering without needing to switch the active theme.
- **`<FavoriteSlot mode="light" | "dark">`** — the Settings page component.
  Shows the current favorite + an edit button that opens the picker in "pick
  favorite" mode.

**Tested in Storybook** as headless components with a mock `useTheme()`
provider. Settings-page and TopBar integrations stay thin (just mount + hand
props).

## TopBar integration

`web/src/components/TopBar/TopBar.tsx` currently renders `<ThemeToggle />` +
more. Adds `<ThemePickerButton />` immediately to its right. Both read from the
same `useTheme()` so state stays consistent.

`ThemeToggle` rewritten to:

- Icon = `solid-icons` light/dark, same as today.
- On click: compute next palette id = `favoriteDark` or `favoriteLight`
  depending on current effective kind.
- Call `setPaletteOptimistic(nextId)` (NOT the current
  `await setTheme + router.invalidate` pattern — instant).
- No `pending` state visible to the user.

## Settings page integration

`web/src/routes/settings.tsx` — the existing Editor Theme section is replaced
with:

- "Favorite light theme" `FavoriteSlot` + "Favorite dark theme" `FavoriteSlot`.
- A "Browse all themes" button that opens the same `<ThemePickerModal>`.
- A note explaining that the quick-toggle in the TopBar cycles between the
  favorites.

No duplicate theme-list rendering — all three surfaces (TopBar picker button,
Settings favorites editor, Settings "Browse all" button) open the same
`<ThemePickerModal>` with slightly different initial modes (`mode="applyOnly"`
vs `mode="setFavoriteDark"` vs `mode="browse"`).

## Custom theme builder — route + components

Users (starting with the project owner) should be able to build themes in-app,
save them as custom themes, and export them as JSON. Shipping a theme-builder
route in phase 1 means the palette surface gets exercised at design time by the
person who'll live with it — early feedback on which roles actually matter.

**Route:** `web/src/routes/settings/themes/new.tsx` (or
`/settings/themes/$themeId.tsx` for edit). Mounts `<ThemeBuilder>` from the
themes package.

**Builder UI** (all under `packages/themes/src/builder/`):

- **`<ThemeBuilder initial? onSave onExport>`** — the page body. Two-column
  layout: left is the live preview (using `<ThemeSwatch>`), right is the role
  editor.
- **`<RoleEditor palette onChange>`** — the scrollable list of every
  `PaletteRole`. Groups by prefix (`app.*`, `editor.*`, `diagnostic.*`,
  `token.*`). Each row:
- **`<RoleRow role value onChange>`** — one row. Label (role id), **Google
  picker** from the vendored solid-color (`<Google />` — the Material-Design hue
  slider + saturation/value square; the cleanest of solid-color's picker
  variants and the closest match to what real theme authors use), hex input
  (supports paste, validates `#RRGGBB` or `#RRGGBBAA`), small square swatch.
  Clicking the hex input selects all; pasting replaces; `Enter` commits. The
  picker is shown inline on row expand (collapsed by default so the role list
  fits on screen).
- **`<MetaFields>`** — name / kind (`light`/`dark`) / Monaco base
  (`vs`/`vs-dark`). Required before save/export.
- **`<BuilderActions>`** — "Save as custom theme" (POSTs to server fn), "Export
  JSON" (triggers download via blob URL), "Revert" (back to `initial`).

Preview is live: as the user adjusts a role, `applyPalette(workingPalette)`
writes vars to `<html>` and Monaco re-themes. The preview area shows a
representative strip (chrome + editor + diagnostic chips + prose + token
snippet).

**Import**: the builder's "Load from JSON" input accepts a pasted theme JSON (or
a dropped file) and populates every role. Useful for tweaking an imported theme
or restoring an exported one.

## Vendored `solid-color` (Google picker only)

Pick `xbmlz/solid-color` (Solid port of react-color) for the color picker. **We
only use the `Google` picker** — react-color's Material-Design-style widget with
a hue slider, saturation/value square, and hex/RGB inputs. It's the
cleanest-looking of the bundled variants and the closest to what desktop theme
editors ship. Ignoring the rest of solid-color's variants (`Sketch`, `Chrome`,
`Photoshop`, `Circle`, `Twitter`, …) keeps our vendored subtree smaller.

**Temporarily vendor the source** into
`packages/themes/src/vendored/solid-color/` so we can re-skin the Google picker
with our palette CSS vars + Tailwind utility classes — turning it into a
standard component that lives inside our system.

**Mechanics:**

- Vendor shape:
  `packages/themes/src/vendored/solid-color/{COPYING, VERSION.md, components/google/, common/, utils/}`.
  Only `components/google/` and its transitive dependencies (hue slider,
  saturation square, shared hex/RGB input bits) come across. The other picker
  variants (`sketch/`, `chrome/`, …) are dropped at vendor time.
- Include the upstream MIT license as `COPYING`.
- `VERSION.md` records the upstream SHA + git URL + "trimmed to Google picker +
  its deps only" + replacement plan.
- Attribution header on each vendored file:
  `/* Vendored from https://github.com/xbmlz/solid-color @ <sha> — see COPYING */`.
- Modifications: swap solid-color's hardcoded colors + inline styles for our
  palette CSS vars + Tailwind utilities. Preserve the component's API
  (`<Google color onChange />`); only re-skin.
- Export from the themes package:
  `import { Google } from "@week0/themes/vendored/solid-color"` — explicit
  subpath makes the dependency legible.

**Long-term plan** (not phase 1): either upstream our skinning changes to
solid-color, or replace with our own picker built on native
`<input type="color">` + a simple HSL wheel. The vendored copy stays small (one
picker, no runtime imports from outside it) so replacement is tractable later.

## Custom-theme storage

Keep built-in themes (JSONs in `packages/themes/`) in-repo. **Custom themes live
in the DB per user**, so they survive logins + sync across devices (the existing
anonymous→named account migration path covers it already).

New table (`packages/db/src/schema/`):

```sql
CREATE TABLE custom_theme (
  id TEXT PRIMARY KEY,                   -- UUID
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,                    -- "light" | "dark" | "high-contrast"
  monaco_base TEXT NOT NULL,             -- "vs" | "vs-dark" | "hc-black" | "hc-light"
  palette_json TEXT NOT NULL,            -- stringified Palette
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_custom_theme_user ON custom_theme(user_id);
```

Server fns (`web/src/server/session.ts` or a new `web/src/server/themes.ts`):

- `createCustomTheme({name, kind, monacoBase, palette})` → `{id}`.
- `updateCustomTheme({id, patch})`.
- `deleteCustomTheme({id})`.
- `listCustomThemes()` — already covered by the session payload, so built-ins +
  customs appear as one unified catalog in `useThemeCatalog()`.

**Catalog unification** — `createThemeCatalog()` in the themes package takes a
list of custom themes as a prop (passed down from the session context) and
merges them with built-ins. Downstream consumers (picker, toggle, settings) see
one list; sources are tagged in `ThemeMeta.source` (`"built-in" | "custom"`).

**Favoriting a custom theme** works the same as built-ins — `favoriteLightTheme`
/ `favoriteDarkTheme` carry its id. If the custom theme is deleted, those fields
fall back to the default built-in for that kind.

**Builder → save → immediate availability**: on save, the new theme id is added
to the merged catalog signal; the user can immediately favorite it / apply it.
Optimistic-apply: the builder was already live-previewing; save just persists.

## Prism cleanup

Current state: two Prism paths (static fallback + runtime-generated for custom
Monaco themes). With palette vars, the dynamic path's reason to exist disappears
— Monaco theme and Prism both read `--palette-token-*`.

- **Delete `web/src/components/MonacoPrismStyle/MonacoPrismStyle.tsx`.**
- **Replace `packages/editor/src/Mdx/prism-theme.css`** with the output of
  `buildPrismCss(palette)` run at package build time (or inline literal, since
  it's static by palette-role name). File lives at `packages/themes/prism.css`
  or is imported dynamically — decide at impl.
- Variant stories and prose code blocks render identical colors across the
  Monaco editor and the article pane.

## Reactive active-theme signal — `createThemeSignal()`

Canvas/SVG/Chart.js consumers can't use CSS variables directly — they need
concrete hex values at render time. Today `LanguageUsageGraph.tsx` reinvents
this: a per-component `resolveCssVar(name)` DOM probe plus a `MutationObserver`
on `<html>` plus a `matchMedia` listener for system changes. Every future chart
will want the same. The themes package publishes a reusable utility so these
consumers stop rolling their own.

```ts
// packages/themes/src/createThemeSignal.ts  (exported from "@week0/themes")
import type { Accessor } from "solid-js";
import type { Palette, ThemeMeta } from "./types";

export type ActiveTheme = {
  id: string;
  meta: ThemeMeta;
  /** Concrete hex values for every role — read from the catalog, not from
   *  getComputedStyle. Cheap, synchronous. */
  palette: Palette;
  /** Escape hatch: resolve any CSS var by name against the live document.
   *  Keeps Chart.js code that references `--color-background-offset` or
   *  similar through legacy aliases working. */
  resolveCssVar(name: string): string;
};

/** Reactive handle to the currently-applied theme. Watches
 *  `document.documentElement[data-palette]` via MutationObserver and
 *  `prefers-color-scheme` via matchMedia. Updates automatically; disposes
 *  listeners via Solid's `onCleanup`. */
export function createThemeSignal(): Accessor<ActiveTheme>;
```

Implementation:

- Initial read: `<html>[data-palette]` attribute → catalog lookup.
- `MutationObserver` on `<html>` with
  `attributeFilter: ["data-palette", "class"]` → re-read + update.
- `matchMedia("(prefers-color-scheme: dark)")` listener → only fires when
  current prefs mean auto-track is engaged.
- `resolveCssVar` uses the standard probe pattern (`createElement("span")` +
  `getComputedStyle`), but cached per-name per-active-theme.
- Everything cleans up on Solid's `onCleanup`.

**Who uses it** (phase 1 landing just publishes the util + one proof-of-concept
adoption):

- `content/.../LanguageUsageGraph.tsx` — drops its ad-hoc `resolveCssVar` +
  mutation observer in favor of `const theme = createThemeSignal();` +
  `createEffect(() => chartColors = {...resolve...from theme()...})`. One
  migration this phase to prove the shape; other chart-shaped consumers can
  migrate opportunistically.

The signal is also handy for Storybook — the theme toolbar decorator sets
`[data-palette]`, the signal fires, the story component re-renders with concrete
colors.

**Tests:**

- Unit (jsdom env): mount a wrapper, mutate `<html>[data-palette]`, assert the
  signal fires with the new `ActiveTheme`.
- Unit: `resolveCssVar` returns the expected hex for a seeded palette.
- Story: `CreateThemeSignal.stories.tsx` renders a live swatch grid driven by
  the signal; toolbar palette switch updates the grid without a reload.

## Storybook global theming

Storybook has `globalTypes` + toolbar entries — the right place for a palette
selector that affects every story in a Storybook, in every package. The themes
package ships a reusable Storybook decorator so each package's
`.storybook/preview.tsx` is a two-line hookup, not a copy-paste.

```ts
// packages/themes/src/storybook.ts (new, exported via "@week0/themes/storybook" subpath)
import type { Decorator } from "storybook-solidjs-vite";
import { catalog } from "./catalog";
import { applyPalette } from "./applyPalette";

export const themeGlobalType = {
  theme: {
    name: "Theme",
    description: "Palette applied to every story",
    defaultValue: "vscode-dark",
    toolbar: {
      icon: "paintbrush",
      items: catalog.map((t) => ({
        value: t.meta.id,
        title: t.meta.name,
      })),
      dynamicTitle: true,
    },
  },
};

export const themeDecorator: Decorator = (Story, ctx) => {
  applyPalette(ctx.globals.theme);
  return Story();
};
```

Each package's `.storybook/preview.tsx` becomes:

```ts
import { themeGlobalType, themeDecorator } from "@week0/themes/storybook";

export const globalTypes = themeGlobalType;
export const decorators = [themeDecorator];
```

Touched Storybook configs this phase:

- `web/.storybook/preview.tsx` — replaces the current `withThemeByClassName`
  with `themeDecorator`. Stories across the web app + globbed packages render
  under the selected palette.
- `packages/themes/.storybook/preview.tsx` — same hookup; the themes package's
  own stories render themselves under the toolbar palette.

Future phases' Storybook configs (workbench, keybindings, command-palette) adopt
the same two-line hookup.

**Important:** the theme toolbar selector is **per-browser-tab Storybook
state**, not the user's persisted preference. It's a developer convenience for
previewing stories under any palette. It doesn't touch the DB; doesn't fire
server fns.

## Monaco fork question

**Decided: no fork.** Audit confirmed:

- Monaco 0.57.0 handles palette changes via `defineTheme` + `setTheme` with no
  customization needed.
- Web-worker setup is stock (`@monaco-editor/loader` defaults).
- No current patches in `patches/monaco-editor*`.
- `rules[]` + `colors{}` in `IStandaloneThemeData` cover every role we need to
  project.

Phase 1 ships without any Monaco patches. Reconsider only if a later phase
(keybindings, command palette) exposes a limitation that `defineTheme` can't
carry.

## Database migration

One migration in `web/drizzle/`:

```sql
ALTER TABLE user_config ADD COLUMN favorite_light_theme TEXT;
ALTER TABLE user_config ADD COLUMN favorite_dark_theme TEXT;
-- monacoTheme column stays; semantics change (now a palette id).
```

New server fns in `web/src/server/session.ts`: `setFavoriteTheme({kind, id})`,
`setPalette({id})`.

## Critical files

**New:**

- `packages/themes/` (whole package per layout above).
- `web/src/routes/settings/themes/new.tsx` — builder route.
- `packages/db/src/schema/customThemes.ts` + migration under `web/drizzle/`.
- `web/src/server/themes.ts` (or extensions to `session.ts`) — custom-theme
  server fns.

**Replaced:**

- `web/src/styles.css` — `@theme` reads palette vars with legacy aliases.
- `web/src/components/ThemeToggle/ThemeToggle.tsx` — optimistic,
  favorites-aware.
- `web/src/components/TopBar/TopBar.tsx` — adds `<ThemePickerButton>`.
- `web/src/routes/settings.tsx` — Appearance section rewired.
- `web/.storybook/preview.tsx` — swap `withThemeByClassName` for
  `themeDecorator` from `@week0/themes/storybook`.
- `packages/db/src/schema/users.ts`, `packages/db/src/data/session.ts`,
  `packages/db/src/contexts/user.tsx` — favorite columns, `useTheme()`
  additions.
- `web/src/server/session.ts` — new server fns.

**Deleted:**

- `web/src/lib/monaco-themes.ts`
- `web/src/components/MonacoPrismStyle/MonacoPrismStyle.tsx`

**Touched as proof-of-concept:**

- `content/units/01-intro-to-learnrobotics/01-orientation/components/LanguageUsageGraph/LanguageUsageGraph.tsx`
  — drops its ad-hoc `resolveCssVar` + mutation observer; uses
  `createThemeSignal()` from the themes package. One migration this phase to
  prove the utility's shape; other chart-shaped consumers migrate
  opportunistically.

**Untouched this phase:**

- Every component rendering
  `bg-background text-primary border-background-offset …`. They keep rendering
  through legacy `--color-*` aliases.
- Prose, Monaco instance, variant panes.

## Verification

1. **`pnpm --filter @week0/themes test`** — emitters (CSS/Monaco/Prism) produce
   deterministic snapshot outputs; importer round-trips a handful of real VS
   Code JSONs; `createThemeSignal` fires on simulated attribute mutations.
2. **`pnpm --filter @week0/themes test:browser`** — `ThemePicker`,
   `ThemePickerModal`, `ThemeBuilder` (role editing, hex paste, save, export),
   `RoleRow` (color picker interaction), and the vendored `solid-color`
   components' stories all pass their `play` functions in Chromium.
3. **`pnpm --filter @week0/themes test:e2e`** — picker-flow spec + builder-flow
   spec: open builder, adjust roles, save, verify the new theme appears in the
   picker catalog and can be selected and favorited.
4. **`pnpm --filter week0-web build`** clean.
   `pnpm --filter week0-web test:e2e --grep "compiles hello-world"` still passes
   — Monaco renders, no component breaks.
5. **Visual:** open `/settings`, pick each theme, confirm instant chrome +
   editor update + no flash. Toggle cycles between favorites. Icon is a
   paintbrush-adjacent `solid-icons` glyph. Open `/settings/themes/new`, adjust
   a few roles, confirm live preview; paste a hex string, confirm it applies;
   save, confirm theme is immediately selectable from the picker.
6. **Chart.js migration proof**: load the lesson with `LanguageUsageGraph`,
   verify the chart re-colors instantly when the theme changes (no page reload,
   no stale colors).
7. **No `#` hex literals outside palette JSONs + vendored solid-color.**
   `rg -n '#[0-9a-fA-F]{3,8}\b' --type=ts --type=tsx web/src packages` → matches
   confined to `packages/themes/*.json` and
   `packages/themes/src/vendored/solid-color/**`. Legacy hex in other components
   stays only as long as no utility reference exists; this phase doesn't sweep
   them (per out-of-scope).

## Reference in `vendor/vscode`

- `src/vs/platform/theme/common/colors/*.ts` — VS Code's semantic color
  registry; good reference for role names worth adding beyond the initial set.
- `src/vs/editor/standalone/common/themes.ts` — base light/dark role names for
  the monacoBase mapping.
- `src/vs/workbench/services/themes/common/colorThemeSchema.ts` — the VS Code
  color-theme JSON schema we're mimicking.

## Out of scope

- **Sweeping existing components onto new role names.** Everything that works
  via `bg-background text-primary` keeps working through aliases. A separate
  cleanup pass (any phase, any time) can migrate class names when touched.
- **Monaco fork.** Not needed.
- **Settings sync across devices.** D1 already backs the row; logged-in user is
  already synced.
- **Theme preview mode on hover in settings.** Nice UX future work; picker's
  hover-to-preview does cover the main case.
- **Shadows/elevation role layer.** Palette is color only this round.
- **Replacing the vendored `solid-color` with a native picker.** Tracked as a
  follow-up — vendored copy stays small and self-contained in the meantime.
- **Sharing custom themes between users.** DB rows are per-user. A
  public-themes-marketplace is a separate product question.
- **Theme versioning / migrations when roles are added.** For now, missing roles
  in a custom theme fall back to a default-light / default-dark value at render
  time; schema evolution is out of scope.
