# Phase 3 — `@week0/keybindings`

**Status:** planned **Depends on:** phase 0 (`vendor/vscode` submodule)
**Parallelizable with:** phase 2

## Context

Keybinding registry + resolver + rebind UI. Standalone package because
keybinding control is a cross-cutting primitive every variant + panel will use,
and students should be able to export their keybindings as `keybindings.json`
that pastes into real VS Code.

## Pieces

**Types:**

```ts
type CommandId = string;
type KeyChord = string; // "Ctrl+Shift+P" or "Ctrl+K Ctrl+T"
type WhenClause = string; // VS Code syntax: "editorFocus && !inQuickOpen"
```

**Registry:**

- `registerCommand({ id, label, category, keybinding, when, handler })`.
- `getCommand(id)`, `allCommands()`, `resolveChord(chord, context)`.
- Solid-reactive — stories subscribe to live changes.

**Context service:** tracks "when" clause variables (`editorFocus`,
`inputFocus`, `platform`, a handful more as we need them). Narrow surface.

**Resolver:** on keydown, matches chord against registry, respects when-clauses,
executes handler.

**Rebind UI:** headless `<KeybindingEditor>` component.

- List of all registered commands.
- Click to rebind, press-a-chord input, conflict detection ("this chord is
  already bound to X").
- Export + import as JSON — format matches VS Code's `keybindings.json` so
  students can paste into real VS Code.

## Vendored utilities from `vendor/vscode`

**First real use of the reference submodule.** Pure logic, ported with
attribution header, no behavior changes.

- `vendor/vscode/src/vs/base/common/keybindings.ts` →
  `packages/keybindings/src/vendored/keybindings.ts`
- `vendor/vscode/src/vs/base/common/keybindingParser.ts` →
  `packages/keybindings/src/vendored/keybindingParser.ts`
- `vendor/vscode/src/vs/platform/contextkey/common/contextkey.ts` →
  `packages/keybindings/src/vendored/contextkey.ts` (when-clause parser)

Any transitively-required pure utilities (`platform.ts`, `arrays.ts`,
`strings.ts`, `event.ts`) get pulled in alongside. Keep the vendored subtree
self-contained — no imports back into `@week0/*`.

## Package shape

```
packages/keybindings/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts            // node env — resolver + parser tests
├── vitest.browser.config.ts    // story + rebind UI tests
├── playwright.config.ts
├── .storybook/
│   ├── main.ts
│   └── preview.tsx
├── src/
│   ├── types.ts                // CommandId, KeyChord, WhenClause, Command, RegistryState
│   ├── registry.ts             // createRegistry() → reactive store + API
│   ├── resolver.ts             // resolveChord, keydown-to-command dispatcher
│   ├── context.ts              // ContextService (when-clause var tracking)
│   ├── KeybindingEditor.tsx    // rebind UI, headless
│   ├── KeybindingEditor.module.css
│   ├── defaults.ts             // the project's default command set (seed only; variants register more)
│   ├── vendored/               // see above — attribution header on each file
│   │   ├── keybindings.ts
│   │   ├── keybindingParser.ts
│   │   ├── contextkey.ts
│   │   └── ...support utils...
│   ├── KeybindingEditor.stories.tsx
│   └── index.ts
├── test/
│   ├── resolver.test.ts
│   ├── parser.test.ts          // snapshots against VS Code parser outputs
│   └── when-clause.test.ts
└── e2e/
    └── rebind-conflict-export.spec.ts
```

## Stories matrix

| Story                    | Asserts                                                                       |
| ------------------------ | ----------------------------------------------------------------------------- |
| `RegistryList`           | commands grouped by category render with current chord                        |
| `RebindClickFlow`        | click command → chord input appears → press keys → chord updates              |
| `ConflictDetection`      | binding a chord already bound → warning + offer to unbind the other           |
| `ExportJson`             | export produces VS Code-compatible JSON (snapshot assertion)                  |
| `ImportJson`             | paste JSON → registry updates to match                                        |
| `WhenClauseContext`      | command gated by `editorFocus` only fires when editor is focused in the story |
| `KeyboardOnlyNavigation` | full rebind flow via keyboard, no mouse                                       |

## Playwright specs

- `rebind-conflict-export.spec.ts` — full flow: open rebind UI, change
  `editor.action.format` chord, trigger conflict with existing binding, resolve
  it, export JSON, assert snapshot matches VS Code's format.

## Pure-function tests

- Resolver: chord → command for simple + chord-sequence (`Ctrl+K Ctrl+T`).
- Parser: snapshot against
  `vendor/vscode/src/vs/base/test/common/keybindingParser.test.ts`'s expected
  outputs for a representative set.
- When-clause evaluator: `editorFocus && !inQuickOpen`, operator precedence,
  negation.

## Keybinding JSON format

Matches VS Code's `keybindings.json`:

```json
[
  { "key": "ctrl+shift+p", "command": "workbench.action.showCommands" },
  { "key": "ctrl+p", "command": "workbench.action.quickOpen" }
]
```

Our commands use the same `workbench.action.*` id convention where there's an
analog, and prefix our own commands with `learnrobotics.*`. Export produces only
the diff from defaults; import merges over defaults.

## Verification

1. Pure-function tests green.
2. All stories pass their `play` functions in Chromium.
3. Playwright spec passes.
4. Exported JSON is byte-identical to a reference snapshot committed in
   `test/__snapshots__/`.
5. Vendored subtree:
   `rg "from.*@learnrobotics" packages/keybindings/src/vendored/` is empty
   (vendored files don't re-depend on our packages).

## Downstream dependents

- Phase 4 (command palette): uses the registry to render + dispatch.
- Phase 6 (preferences UI): links to the rebind UI.

## Out of scope for this phase

- Command palette UI (phase 4).
- Per-variant command registration (handled by each variant when it migrates).
- Mac-specific chord translation (`Cmd+` vs `Ctrl+`). The vendored parser
  handles it; our defaults are platform-aware via `isMac()` from context.
