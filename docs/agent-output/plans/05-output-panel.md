# Phase 5 — Output / problems panel

**Status:** planned **Depends on:** phase 1 (palette for diagnostic colors),
phase 2 (workbench)

## Context

Solid rewrite of VS Code's Output pane + Problems view. Reads diagnostic and
stdout data from variant stores; renders inside a workbench panel.

**Scope:**

- **Output** — per-channel log buffers, filter, clear, stream.
- **Problems** — grouped diagnostics view with file:line:col links that jump to
  source. Replaces the current `CompilePane` content with a VS Code-shaped
  presentation.

## Where it lives

Starts as a module inside `@week0/editor` since it's tightly coupled to variant
state (`store.stdout()`, `store.diagnostics()`). Promote to its own package only
if it starts needing capabilities outside the editor.

**Not a separate package this phase.** New files under
`packages/editor/src/Views/Output/` + `packages/editor/src/Views/Problems/`.

## Pieces

**Output:**

- `<OutputPanel channels={signal} activeChannel={signal} onChannelChange>`
- Channel-select dropdown at the top.
- Buffer stream (auto-scroll when at bottom; pause when scrolled up).
- Clear button, pin-to-bottom toggle.
- Lines auto-link URLs and file paths in the current VFS.

**Problems:**

- `<ProblemsPanel diagnostics={signal}>`
- Grouped by file, severity-sorted.
- Click line → emit `onJumpTo(file, line, column)` for the host to focus the
  Monaco editor and reveal the position.
- Filter by severity (error / warning / info).
- Count badge in the panel header + tab.

Both use `diagnostic.*` palette roles from phase 1.

## Integration

Variants expose their diagnostic + stdout signals through the existing
`useCodeRunner` store. The output/problems views subscribe directly. No new
protocol; just new views that consume existing state.

When phase 7 migrates CodeRunner onto the workbench, the default layout places
Output + Problems as tabs in the bottom `Panel` of the workbench. Until then,
variants can opt in by importing the view components into their current shells.

## Package shape additions (inside `packages/editor`)

```
packages/editor/src/Views/
├── Output/
│   ├── OutputPanel.tsx
│   ├── OutputPanel.module.css
│   ├── OutputPanel.stories.tsx
│   └── index.ts
└── Problems/
    ├── ProblemsPanel.tsx
    ├── ProblemsPanel.module.css
    ├── ProblemsPanel.stories.tsx
    └── index.ts
```

Exports from `packages/editor/src/index.ts` so hosts can import.

## Stories matrix

| Story                           | Asserts                                                 |
| ------------------------------- | ------------------------------------------------------- |
| `Output.Empty`                  | shows empty-state message                               |
| `Output.SingleChannel`          | buffer renders, auto-scrolls to bottom                  |
| `Output.MultipleChannels`       | dropdown switches, buffers isolated                     |
| `Output.ScrollLockOnUserScroll` | scrolling up pauses auto-scroll; bottom-button resumes  |
| `Output.ClearButton`            | clear empties the active channel's buffer               |
| `Problems.Empty`                | "No problems detected"                                  |
| `Problems.MixedSeverities`      | errors grouped above warnings above infos               |
| `Problems.ClickJumpsToLine`     | click row emits `onJumpTo` with correct args            |
| `Problems.FilterBySeverity`     | toggling warning filter hides warning rows              |
| `Problems.ColorsFromPalette`    | all severity chips render with `--palette-diagnostic-*` |

## Verification

1. `pnpm --filter @week0/editor test:browser` — all new stories pass their
   `play` functions.
2. `rg "bg-red|text-red|bg-yellow|text-yellow"` in `Views/` is empty — colors
   come from palette roles, not Tailwind presets.
3. `pnpm --filter week0-web build` clean; existing CompilePane still works
   (Output/Problems don't replace it until a variant opts in).

## Reference in `vendor/vscode`

- `src/vs/workbench/contrib/output/browser/outputView.ts` — Output pane UX.
- `src/vs/workbench/services/output/common/output.ts` — channel model.
- `src/vs/workbench/contrib/markers/browser/markersView.ts` — Problems view.

## Out of scope for this phase

- Replacing the current `CompilePane` in `CodeRunner`. Views are additive;
  CodeRunnerShell migration is phase 7.
- Terminal pane.
- Debug Console pane.
- Promoting to its own package (reconsider when we have a non-editor caller).
