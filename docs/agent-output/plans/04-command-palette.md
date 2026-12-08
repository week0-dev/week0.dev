# Phase 4 — `@week0/command-palette`

**Status:** planned **Depends on:** phase 0 (`vendor/vscode`), phase 1
(palette), phase 3 (keybindings) **Also needs:** phase 2's workbench for the
overlay container positioning

## Context

The fuzzy-searchable overlay. `Ctrl+Shift+P` opens the command mode; `Ctrl+P`
opens Quick Open (file picker) mode. Extensible to other modes later (e.g., `?`
for help) via the same component.

## Pieces

- `<CommandPalette>` — headless overlay. Props:
  - `open: boolean`, `onClose: () => void`
  - `items: Item[]` (commands, files, etc.) with
    `{ id, label, sublabel?, icon?, category?, keybinding? }`
  - `onSelect: (id: string) => void`
  - `mode?: string` — prefix label (e.g., `>` for command mode)
  - `placeholder?: string`
- Fuzzy-ranked results with highlighted match segments.
- Keyboard navigation (↑/↓, Enter, Esc, Tab).
- `createCommandPalette()` hook — wires `Ctrl+Shift+P` + `Ctrl+P` defaults
  through `@week0/keybindings`.

## Vendored utilities from `vendor/vscode`

- `vendor/vscode/src/vs/base/common/fuzzyScorer.ts` →
  `packages/command-palette/src/vendored/fuzzyScorer.ts`. The scoring algorithm
  QuickOpen uses — pure TS, ~500 lines.
- `vendor/vscode/src/vs/base/common/filters.ts` →
  `packages/command-palette/src/vendored/filters.ts`. `matchesFuzzy`,
  `matchesContiguousSubString` for highlight-match segment rendering.

Attribution headers; no behavior changes.

## Integration contract

- **Command mode** (`Ctrl+Shift+P`): items come from `@week0/keybindings`
  registry. Selecting one invokes its handler through the registry.
- **Quick Open** (`Ctrl+P`): items come from a `FilePicker` provider passed in
  by the host (web app). Provider shape:
  ```ts
  type FilePickerProvider = {
    list(): File[]; // reactive; signal
    open(path: string): void;
  };
  ```
  Palette doesn't know about VFS or editors — just file-id-and-label pairs.

## Package shape

```
packages/command-palette/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── vitest.browser.config.ts
├── playwright.config.ts
├── .storybook/{main.ts,preview.tsx}
├── src/
│   ├── types.ts                // Item, PaletteMode, FilePickerProvider
│   ├── CommandPalette.tsx
│   ├── CommandPalette.module.css   // overlay backdrop, result row hover
│   ├── useFuzzyMatch.ts        // reactive wrapper over vendored fuzzyScorer
│   ├── createCommandPalette.ts // hook: registers Ctrl+Shift+P + Ctrl+P
│   ├── vendored/
│   │   ├── fuzzyScorer.ts
│   │   ├── filters.ts
│   │   └── ...support...
│   ├── CommandPalette.stories.tsx
│   └── index.ts
├── test/
│   ├── fuzzy-ranking.test.ts   // snapshot ranking against VS Code's test fixtures
│   └── highlight-segments.test.ts
└── e2e/
    ├── open-command-run.spec.ts
    ├── open-quick-open-pick-file.spec.ts
    └── keyboard-only.spec.ts
```

## Stories matrix

| Story                   | Asserts                                                    |
| ----------------------- | ---------------------------------------------------------- |
| `ClosedByDefault`       | nothing rendered until `open={true}`                       |
| `CommandMode`           | `>` prefix, commands listed with keybindings right-aligned |
| `FuzzySearch`           | typing filters + reranks; highlighted segments correct     |
| `QuickOpenMode`         | file list from mock provider, no prefix                    |
| `ArrowKeyNavigation`    | ↑/↓ moves selection without mouse                          |
| `EnterSelects`          | Enter invokes `onSelect` with highlighted id               |
| `EscClosesCloses`       | Esc fires `onClose`                                        |
| `EmptyResultsMessage`   | query with no matches shows empty state                    |
| `ScrollsLongResults`    | 500 items scroll smoothly, keyboard nav scrolls into view  |
| `KeybindingsBadgeRight` | each command row shows its chord right-aligned             |

## Playwright specs

- `open-command-run.spec.ts` — Ctrl+Shift+P → type "format" → Enter → format
  command's handler fires.
- `open-quick-open-pick-file.spec.ts` — Ctrl+P → type partial filename → ↓ →
  Enter → provider's `open()` called with correct path.
- `keyboard-only.spec.ts` — full flow with no mouse.

## Verification

1. Fuzzy ranking snapshots match VS Code's expected ranking for representative
   inputs (lift test fixtures from
   `vendor/vscode/src/vs/base/test/common/fuzzyScorer.test.ts`).
2. All stories' `play` functions pass in Chromium.
3. All three Playwright specs pass.
4. Typecheck clean.
5. `pnpm --filter week0-web build` unchanged (palette hasn't been mounted into
   the app yet — that's a `web/` follow-up after this phase).

## Reference in `vendor/vscode`

- `src/vs/platform/quickinput/browser/*` — QuickInput UI reference.
- `src/vs/platform/commands/common/commands.ts` — command registry shape.

## Out of scope for this phase

- Mounting the palette into `web/` — happens after the package is ready.
- Settings mode / help mode. Extensible later via additional `mode` prefixes.
- Recently-used ranking boosts (`vendor/vscode/src/vs/base/common/mru.ts`
  reference for when we add it).
