# Phase 2 — `@week0/workbench` (paneling primitives)

**Status:** done (2026-12-04)
**Depends on:** phase 1 (`@week0/theme`)

## Context

The current editor renders through
`packages/editor/src/Panels/CodeRunnerShell.tsx`, a 4-column CSS Grid that
implements its own pointer-capture resize, localStorage persistence, and
column locking. No tabs-out-of-splits abstraction, no drag-to-reorder, no
drag-to-split. Every variant that wants a different layout rewrites it.
Recording mode is a conditional branch inside the same shell. The installed
`solid-resizable-panels` package is dormant.

This phase lands the primitives as a standalone package with its own vite +
vitest + Playwright targets, so paneling is developed and tested in isolation.
**No variant touches this round.** `CodeRunner` keeps using `CodeRunnerShell`
exactly as it does today; migration is phase 7.

## Data model

```ts
export type PanelLayout = SplitNode | StackNode;

export type SplitNode = {
  kind: "split";
  direction: "horizontal" | "vertical";
  children: readonly PanelLayout[];
  sizes: readonly number[]; // percentages summing to 100
};

export type StackNode = {
  kind: "stack";
  tabs: readonly string[];
  active: string; // must be one of tabs
};

export type PanelRegistry = Record<string, PanelEntry>;
export type PanelEntry = {
  title: string;
  content: () => JSX.Element; // thunk — defers JSX to avoid solid-refresh HMR hydration crashes
  icon?: () => JSX.Element;
};
```

Pure data operations (`tree.ts`): `findPanel`, `removePanel`, `addPanel`,
`splitStack`, `normalizeLayout` (collapses empty stacks, re-balances sizes,
flattens single-child splits). Unit-tested as pure functions.

## Components

- **`<Workbench>`** — top-level controlled component. Props: `layout`,
  `registry`, `onLayoutChange?`. Wraps `<DragDropProvider>` from
  `@thisbeyond/solid-dnd`; recursively renders the tree.
- **`<Split>`** — internal. Wraps `<PanelGroup direction>` from
  `solid-resizable-panels`; one `<Panel>` per child. Emits `onLayout`
  back to `<Workbench>` so the tree can emit `onLayoutChange`.
- **`<TabStack>`** — internal. Tab bar + active-panel content. Each tab is
  a `<Draggable>`; the stack is also a `<Droppable>` with four edge zones
  - center.
- **`<PanelContent>`** — wraps a registry entry's `content()` thunk; provides
  panel id/title via context.

Styling: Tailwind utilities for defaults; palette CSS vars from phase 1 for
colors. `.module.css` siblings for drag-drop zone pulses, resize handle hover
transitions, keyframes (per the styling convention).

## Drag mechanics

Three interactions via solid-dnd:

1. **Reorder within a stack** — drop a tab on another tab in the same stack.
2. **Move tab to another stack** — drop on a different stack's center zone.
3. **Split with a tab** — drop on one of four edge zones (top/bottom/left/right).
   Replaces the target stack with a `SplitNode` whose children are
   `[targetMinusTab, newStackWithTab]` ordered per edge. Normalize the
   result if the source stack is now empty.

Drop zone visuals: on drag over, the target stack renders four semi-transparent
overlays + center highlight; active zone brightens. Four `useDroppable`
children per stack; the body is the center zone.

## Persistence boundary

`<Workbench>` is **fully controlled** — never writes to localStorage. Caller
owns the `layout` state and decides what to do with `onLayoutChange`.
`createPersistedLayout(key, initial)` in `persist.ts` is an opt-in helper that
backs state with localStorage. Keeps the package headless.

## Package shape

```
packages/workbench/
├── package.json              // scripts: test, test:browser, test:e2e, storybook, build-storybook, typecheck
├── tsconfig.json
├── vite.config.ts            // used by vitest-browser + storybook
├── vitest.config.ts          // node env, runs pure tree tests
├── vitest.browser.config.ts  // playwright-browser provider, runs component + story tests
├── playwright.config.ts      // webServer: storybook on port 6007, testDir: e2e
├── .storybook/
│   ├── main.ts
│   └── preview.tsx           // palette-aware decorator (reads @week0/theme)
├── src/
│   ├── types.ts
│   ├── tree.ts
│   ├── Workbench.tsx
│   ├── Split.tsx
│   ├── Split.module.css      // resize handle transitions
│   ├── TabStack.tsx
│   ├── TabStack.module.css   // drop zone pulses, tab drag ghost
│   ├── PanelContent.tsx
│   ├── persist.ts
│   ├── Workbench.stories.tsx
│   ├── __fixtures__/layouts.ts
│   └── index.ts
├── test/
│   └── workbench-tree.test.ts
└── e2e/
    ├── drag-split-each-edge.spec.ts
    ├── drag-reorder-many.spec.ts
    ├── nested-resize-persist.spec.ts
    ├── empty-stack-collapse.spec.ts
    └── a11y-smoke.spec.ts
```

## Stories matrix

| Category          | Story                           | Asserts                                                                            |
| ----------------- | ------------------------------- | ---------------------------------------------------------------------------------- |
| Static layouts    | `SinglePanel`                   | one tab bar, one active panel renders registry content                             |
|                   | `TwoPanelHorizontalSplit`       | two panels side by side, divider grabbable                                         |
|                   | `TwoPanelVerticalSplit`         | same, vertical                                                                     |
|                   | `NestedSplits`                  | row with a column on one side, 3 tab stacks total                                  |
|                   | `TabStackThreeTabs`             | three tab chips visible, clicking each changes active content                      |
|                   | `IDELayout`                     | left files tab, center editor + preview split, right console — the realistic shape |
| Resize            | `DragDividerResizes`            | pointer-drag on divider updates `onLayoutChange` with new sizes[]                  |
|                   | `ResizeClampedByMin`            | panel with `minSize` doesn't shrink past it                                        |
| Tab click         | `ClickTabChangesActive`         | clicking inactive tab fires `onLayoutChange` with `active` updated                 |
| Drag reorder      | `DragTabReordersWithinStack`    | drag tab[0] after tab[2] → reordered                                               |
| Drag move         | `DragTabIntoAnotherStack`       | tab moves between stacks, old stack preserves other tabs                           |
| Drag split        | `DragTabToEdgeCreatesSplit`     | drop on top-edge → target stack replaced with SplitNode                            |
|                   | `DragTabToEachEdge`             | one story per edge verifying correct split direction + child order                 |
| Normalize         | `EmptyStackCollapses`           | last tab dragged out → stack removed, sibling claims space                         |
|                   | `SinglyNestedSplitFlattens`     | split with one child → tree-normalize unwraps                                      |
| Controlled        | `ExternallyControlledLayout`    | parent story owns signal; mutating externally updates render                       |
| Registry fallback | `MissingRegistryEntry`          | tab whose id isn't in registry renders labelled fallback                           |
| Visual            | `WithIconsAndLongTitles`        | tab chrome handles overflow (ellipsis + tooltip)                                   |
| A11y              | `KeyboardActivationBetweenTabs` | arrow-keys on focused tab bar cycle active                                         |

Each story's `play` function asserts its behavior. `@storybook/addon-vitest`
runs them in Chromium.

## Playwright specs (multi-step pointer sequences)

| Spec                            | Covers                                                                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drag-split-each-edge.spec.ts`  | For each of top/bottom/left/right, drag a tab from another stack. Asserts drop-zone highlight at correct edge + resulting SplitNode shape (via a `__workbenchDebug__` test-only `window` global). |
| `drag-reorder-many.spec.ts`     | Stack with 6 tabs; drag tab[5] before tab[0], then tab[2] to end. Mixes keyboard arrow-key reorder.                                                                                               |
| `nested-resize-persist.spec.ts` | Page using `createPersistedLayout`, drag a divider, reload, assert sizes survive.                                                                                                                 |
| `empty-stack-collapse.spec.ts`  | Drag last tab out of a stack, assert stack disappears + sibling expands.                                                                                                                          |
| `a11y-smoke.spec.ts`            | axe-core against each major story; zero critical violations.                                                                                                                                      |

Pure-function tests (`test/workbench-tree.test.ts`) cover `findPanel`,
`removePanel`, `splitStack` for all four edges, `normalizeLayout` idempotency,
serialization round-trip.

## Package dependencies

- `peerDependencies`: `solid-js`, `@thisbeyond/solid-dnd`, `solid-resizable-panels`.
- `devDependencies`: `vitest`, `@vitest/browser`, `@vitest/browser-playwright`,
  `vite-plugin-solid`, `@playwright/test`, `storybook`, `storybook-solidjs-vite`,
  `@storybook/addon-vitest`, `@axe-core/playwright`, `typescript`,
  `@week0/theme` (for stories).

## Verification

1. `pnpm --filter @week0/workbench test` — pure tree tests green.
2. `pnpm --filter @week0/workbench test:browser` — every story
   passes its `play` function in Chromium.
3. `pnpm --filter @week0/workbench test:e2e` — all five Playwright
   specs pass.
4. `pnpm --filter @week0/workbench typecheck` clean.
5. `pnpm --filter week0-web build` + e2e `--grep "compiles hello-world"`
   still pass — proves this new package doesn't break anything that touches
   `@week0/ui`, `packages/editor`, or the web app.

## Reference in `vendor/vscode`

- `src/vs/workbench/browser/parts/editor/*` — editor group / tab reorder /
  drag-to-split visuals. UX reference only; no vendoring this phase.

## Out of scope for this phase

- Variant migration (phase 7).
- Recording mode cleanup.
- Close-tab / add-tab interactions (fixed registry per round).
- D1-backed layout persistence (localStorage is the helper's only backend).
