# The 500 page renders unstyled when `RootDocument` never ran

## Symptom

`__root`'s `errorComponent` (`web/src/routes/__root.tsx:121`) renders as
unstyled default serif on a white background — no card, no theme colors, no
wordmark glyphs. The 404 (`notFoundComponent` on the same route) looks correct,
even though both paths go through the same `<ErrorPage>` component at
`web/src/components/ErrorPage/ErrorPage.tsx`.

## Root cause

The palette CSS custom properties (`--palette-app-background`,
`--palette-accent-primary`, etc.) are injected into the DOM by a
`<style id="__learnrobotics-palette-vars__">` tag that lives inside
`RootDocument`'s `<head>` — see `web/src/routes/__root.tsx:223-228`:

```tsx
<style id="__learnrobotics-palette-vars__" innerHTML={PALETTE_STYLESHEET} />
```

`PALETTE_STYLESHEET` is pre-built once per module load from `buildBaseLayer` +
`buildCatalogStylesheet` (`__root.tsx:43-48`). It's the single source of
`--palette-*` custom properties on the page.

`web/src/styles.css` additionally and deliberately wipes Tailwind's built-in
color namespace:

```css
@theme {
  --color-*: initial;
}
```

Every palette-driven utility used in the site — including `text-accent-primary`,
`bg-background`, `border-background-offset`, `text-foreground-muted`,
`text-foreground-subtle`, plus `<Logo />`'s own `fill-accent-primary` /
`fill-accent-danger` — relies on `--palette-*` resolving to a real color. When
the stylesheet isn't present, those utilities don't fall through to a
named-color fallback (`red`, `blue`, etc.) — they resolve to `initial`, i.e.
nothing visible.

### Why the 500 misses it

TanStack's `errorComponent` fires on `__root` for throws that bubble all the way
up, including:

- throws from inside `RootDocument` itself (its own render),
- throws from `RootDocument`'s descendants that cross a React/Solid render
  boundary before the error catches a lower-level `errorComponent`,
- route-level `beforeLoad` rejects (session fetch, environment fetch),
- client-side hydration errors in the root subtree.

In all these cases TanStack's fallback shell is used instead of `RootDocument`,
so `<style id="__learnrobotics-palette-vars__">` is never emitted. No palette
vars exist, so palette utilities resolve to nothing.

### Why the 404 is fine

`notFoundComponent` fires when **no leaf route matches** but the root route
still does. `RootDocument` runs, the palette stylesheet is injected into
`<head>`, and `<ErrorPage>` renders inside that styled shell. The component code
is identical to the 500 — only the surrounding environment differs.

## Known-good palette values

Source: `web/src/styles.css:100-107`. Reproduced here so a future fix can inline
them without re-deriving:

| Role             | Light     | Dark      |
| ---------------- | --------- | --------- |
| background       | `#f6f3f4` | `#1e1e1e` |
| backgroundOffset | `#e2dedf` | `#252526` |
| foreground       | `#121212` | `#cccccc` |
| foregroundMuted  | `#2f2d2e` | `#9d9d9d` |
| foregroundSubtle | `#3d3b3c` | `#6b6b6b` |
| accent-primary   | `#0066b3` | `#007acc` |
| accent-danger    | `#ed1c24` | `#f14c4c` |

CSS `light-dark()` plus `color-scheme: light dark` on the element tracks the OS
preference without needing the palette stylesheet, which is enough for an error
surface that doesn't need to respect the user's chosen theme (system-level
light/dark is fine).

## Fix sketch

Not a full plan — just enough for whoever picks this up:

- Introduce a self-contained `InlineErrorPage` component (e.g.
  `web/src/components/ErrorPage/InlineErrorPage.tsx`) with:
  - An inline `<style>` tag scoped with a prefix class (e.g. `.w0-err`) so
    nothing leaks out and nothing from site CSS needs to leak in.
  - An inline wordmark SVG — don't import `@week0/ui`'s `<Logo />`, which uses
    `fill-accent-primary` / `fill-accent-danger` palette classes that will be
    invisible for the same reason.
  - Literal hex colors wrapped in `light-dark(...)`, `color-scheme: light dark`
    on the root.
- Caller (`__root.tsx errorComponent`) resolves Paraglide messages and
  `localizeHref("/")` and hands them in as plain string props. Keeps the
  component itself free of module-level side effects that could re-tickle the
  same crash paths.
- Keep the existing `ErrorPage.tsx` for the 404 path — it works correctly and
  uses the palette so it visually matches the rest of the site.
- Move the inline Reload `<button>` currently built in `__root.tsx:162-170` into
  the new component — it has the same palette-class problem.

## Loose end: the JSON-500 escape paths

A separate concern surfaced during this investigation but was explicitly
deferred: `createServerFn` handlers and `routes/api/**` file-route handlers can
throw uncaught and surface a JSON error response to a user who hits those URLs
directly in a browser. This doc only covers the _styling_ failure. See
`web/src/routes/api/{export.ts, auth/$.ts, bundles/**, content/md/**}` and any
`createServerFn` without explicit catch for the handlers that could be wrapped
if/when this gets picked up.
