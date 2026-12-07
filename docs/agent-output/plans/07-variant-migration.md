# Phase 7 — Variant migration onto workbench

**Status:** planned
**Depends on:** phase 1 (palette), phase 2 (`@week0/workbench`)

## Context

Port existing editor variants from `CodeRunnerShell` (4-column CSS grid,
pointer-based resize) onto `<Workbench>` (tree-shaped panels, drag-reorder,
drag-split). The last major shell migration before the IDE shape is fully
in place.

## What migrates

- **`CodeRunner`** — the main one. Was a `<CodeRunnerShell>` with 4 fixed
  columns (article? / files? / editor / console). Becomes a `<Workbench>`
  with a default layout:
  ```
  horizontal split:
    SideBar (stack: Files view)
    main vertical split:
      EditorArea (stack: editor tabs)
      Panel (stack: Output, Problems, Deps)
    (optional) ArticlePanel (stack: Lesson article view)
  ```
- **`CodeRunnerShell`** — deleted after CodeRunner migrates. Its localStorage
  resize persistence replaced by `createPersistedLayout`.
- **Recording mode** — becomes a layout augmentation. When `recording` is
  passed, the default layout gets an extra horizontal split under
  EditorArea with the `ReplayEditor` panel. No `<Show when={recording}>`
  branches inside CodeRunner.

## What stays put

- **`Reading`** — no panels, no workbench. Centered article layout.
- **`Quiz`** — same. Full-page questions.

Workbench is paneling; variants without panels don't need it.

## Panel registry for CodeRunner

Each panel's content comes from existing components:

```ts
const registry: PanelRegistry = {
  "files":          { title: "Files",    content: () => <ProjectFilesPanel /> },
  "editor":         { title: store.activeFile(), content: () => <CodeEditorPane ...props /> },
  "replay-editor":  { title: "Replay",   content: () => <ReplayEditorPane ...props /> },  // only when recording
  "output":         { title: "Output",   content: () => <OutputPanel /> },     // from phase 5
  "problems":       { title: "Problems", content: () => <ProblemsPanel /> },   // from phase 5
  "deps":           { title: "Deps",     content: () => <DepsPane /> },         // existing
  "article":        { title: lessonTitle, content: () => props.articleSlot?.() },
};
```

Editor tab title is dynamic — pulls from `store.activeFile()`. Phase 2's
`PanelEntry.title` is a string; this phase either widens it to `string | (() => string)`
or wraps in a reactive label component. Decide at implementation.

## Default layout per starter

```ts
function defaultCodeRunnerLayout(opts: {
  withArticle: boolean;
  withFiles: boolean;
  withRecording: boolean;
}): PanelLayout {
  const main: PanelLayout = {
    kind: "split",
    direction: "vertical",
    children: [
      { kind: "stack", tabs: ["editor"], active: "editor" },
      { kind: "stack", tabs: ["output", "problems", "deps"], active: "output" },
    ],
    sizes: [70, 30],
  };
  // ...compose SideBar, Article, Recording-editor split as needed.
  return assembled;
}
```

`createPersistedLayout` seeds from the default; user edits override.

## Files touched

- `packages/editor/src/Variants/CodeRunner/CodeRunner.tsx` — replace
  `CodeRunnerShell` with `<Workbench>`. Delete recording conditional.
- `packages/editor/src/Variants/CodeRunner/layout.ts` (new) — the default
  layout + registry builder.
- `packages/editor/src/Panels/CodeRunnerShell.tsx` — deleted.
- `packages/editor/src/Panels/PanelFrame.tsx` — keep (used elsewhere? audit).
- `web/src/routes/playground.tsx`, lesson route — callers of `<CodeRunner>`
  may need to pass the same props; no changes if the component's public API
  is preserved.
- `packages/editor/test-browser/code-runner-store.test.tsx` — update stub
  layout expectations.
- `web/e2e/compiler.spec.ts` — selectors may shift; update as needed.

## Verification

1. `pnpm --filter @week0/editor test:browser` — all existing
   component tests still pass with the new shell.
2. `pnpm --filter week0-web test:e2e --grep "compiles hello-world"`
   still passes. Lesson rendering + Run + stdout all work.
3. New e2e: open `/en/playground?s=main-hello-world`, drag the Problems
   tab from the bottom panel to the right side (drag-to-split), verify
   it moves and the layout persists on reload.
4. Recording mode: open a lesson with a recording, verify the Replay
   panel mounts automatically, replay works.
5. `pnpm --filter week0-web build` clean.
6. `rg "CodeRunnerShell"` is empty.

## Reference in `vendor/vscode`

- `src/vs/workbench/browser/layout.ts` — how VS Code defines its default
  Workbench layout; useful for shape ideas, not porting.

## Out of scope for this phase

- Reading / Quiz variant changes (they don't need workbench).
- Adding new panels to the default layout (WpiLib Visualizer, Simulator) —
  those land per-variant when they exist.
- Multi-group editors (two editor areas side by side). The workbench
  primitive supports it; CodeRunner's default layout is single-editor.
  User can drag-split manually.
