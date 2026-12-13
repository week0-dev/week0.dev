# Web IDE roadmap — Solid-native rewrites of VS Code systems

Long-form plan docs. Each phase has its own file; this index names the order,
dependencies, and current status. The master context + architecture overview
lives at the top of this file; per-phase scope / deliverables / verification
lives in the corresponding `0N-*.md`.

## Direction

The project is progressively becoming a web IDE whose graduation target is
desktop VS Code. The commitment is **Solid-native implementations, VS Code's
source as a reference document.** Not imports, not
`@codingame/monaco-vscode-api`, not an extension host. VS Code is a 10-year
ship-everything surface (SCM, debug, terminal, tasks, settings-sync, 15-language
i18n, extension host, every language's syntax grammar, DI service graph). A
Java-teaching web client uses maybe 5% of that; carrying the rest costs a
client-only bundle in the MB range and framework lock-in. Solid rewrites that
read VS Code's source give us muscle-memory transfer without the weight, and
keep the codebase legible to one person.

## Reference: `vendor/vscode`

`microsoft/vscode` is pinned as a shallow git submodule at `vendor/vscode/`.
**Reference-only.** Nothing in our build imports from it. Pure utilities (fuzzy
match, keybinding parsing, uri, path) may be vendored file-by-file with
attribution header into the package that needs them; nothing else.

## Target architecture

Layers, bottom-up. Each one a separate workspace package when it's heavy enough
to warrant one.

1. **Monaco widget** — already in place. Our boundary at the widget.
2. **Theme / semantic palette** (`@week0/theme`, phase 1) — single named palette
   driving CSS vars for chrome + Monaco `IStandaloneThemeData`
   - Prism token binding. Current hardcoded-hex Monaco themes go away.
3. **Workbench shell** (`@week0/workbench`, phase 2) — splits, tab stacks,
   drag-to-reorder, drag-to-split, controlled layout tree.
4. **Keybinding registry** (`@week0/keybindings`, phase 3) — command ids + chord
   bindings + context-aware resolver + rebind UI. VS Code's `keybindings.json`
   format, ported pure utilities for parsing.
5. **Command palette** (`@week0/command-palette`, phase 4) — fuzzy-searchable
   overlay, Quick Open mode, uses phase 3's registry.
6. **Output / problems panels** (phase 5) — Solid rewrites of VS Code's Output
   pane + Problems view. Diagnostic colors from palette.
7. **Preferences / settings** (phase 6) — minimal form; see `06-preferences.md`
   for the exposed-settings table.
8. **Variants** — unchanged shape (component + provider + store). Migrate onto
   the workbench shell variant-by-variant (phase 7). Recording mode becomes a
   workbench layout augmentation.
9. **File tree + explorer-adjacent UI** — already in `@week0/ui`'s `FileTree`.
   Parity audit vs VS Code's Explorer is a separate low-priority phase.

## Styling convention (applies to all phases)

- **Primary**: Tailwind + palette CSS vars. Phase 1 keeps `--color-*` aliases so
  existing utility names (`bg-background text-primary`) continue to work.
- **CSS modules** where Tailwind is awkward: drag-drop zone pulses, resize
  handle transitions, keyframes, container queries. Named `Foo.module.css`
  beside `Foo.tsx`.
- **No ad-hoc inline styles** for anything that could be a class.
  `style={{ ... }}` reserved for runtime-computed values (grid templates with
  dynamic sizes, drag transforms).
- **No raw hex literals** in component source. Palette files are the only place
  `#` literals live.

## Phase order + status

| #   | Phase                                                       | File                                                   | Status  | Depends on                  |
| --- | ----------------------------------------------------------- | ------------------------------------------------------ | ------- | --------------------------- |
| 0   | VS Code reference submodule                                 | (landed inline — see §Reference above)                 | done    | —                           |
| 1   | `@week0/themes` (consolidate palette + selection + builder) | [`01-theme.md`](./01-theme.md)                         | done    | 0                           |
| 2   | `@week0/workbench` (paneling primitives)                    | [`02-workbench.md`](./02-workbench.md)                 | done    | 1                           |
| 3   | `@week0/keybindings` (registry + resolver + rebind UI)      | [`03-keybindings.md`](./03-keybindings.md)             | planned | 0                           |
| 4   | `@week0/command-palette` (overlay + quick open)             | [`04-command-palette.md`](./04-command-palette.md)     | planned | 0, 1, 3                     |
| 5   | Output / problems panel                                     | [`05-output-panel.md`](./05-output-panel.md)           | planned | 1, 2                        |
| 6   | Preferences UI                                              | [`06-preferences.md`](./06-preferences.md)             | planned | 1 (+ 3 for keybinding link) |
| 7   | Variant migration onto workbench                            | [`07-variant-migration.md`](./07-variant-migration.md) | planned | 1, 2                        |
| 8   | `@week0/offline` package + build-time asset graph           | [`08-offline-package.md`](./08-offline-package.md)     | planned | —                           |

## Dependency diagram

```
phase 0 (submodule)   [done]
   └── phase 1 (theme / palette)
         ├── phase 2 (workbench)
         │     ├── phase 5 (output panel, inside a workbench panel)
         │     └── phase 7 (variant migration)
         ├── phase 3 (keybindings)
         │     ├── phase 4 (command palette)    [also needs phase 2 for overlay container]
         │     └── phase 6 (preferences UI, keybindings link)
         └── phase 6 (preferences UI, independently of keybindings link)
```

Once phase 1 lands, phases 2 and 3 are parallelizable. Once phase 2 lands, 5/7
and 4 unblock. Phase 6 can actually ship any time after 1 (it just gains richer
content when 3 arrives).

## Collaboration track (share links + teams)

Separately from the IDE rewrite, the `collaboration/` subfolder tracks five
phases that add shared content and team management on top of the existing
single-account surface: [`collaboration/README.md`](./collaboration/README.md).
Independent of the IDE phases above — can proceed in parallel.

Short form: `01 Share links` (independent) · `02 Teams foundation` → split into
`03 Admin visibility` and `04 Team landing` → `05 Admin progress view`.

## Settings exposed to users

Narrow by design. See [`06-preferences.md`](./06-preferences.md) for the full
table with types + defaults + status. Not exposing: font family, minimap,
autosave interval, insert-spaces-vs-tabs, rulers, bracket-pair colorization, any
of VS Code's 2000+ `editor.*` knobs.

## Per-phase planning workflow

Each phase file above is the long-form plan when the phase is ready to execute.
Order of operations per phase:

1. Agent + user review `0N-*.md`.
2. Re-run `/plan` if scope has shifted since first write; otherwise the file is
   the plan.
3. ExitPlanMode → implement.
4. Flip Status in this README from `planned` → `in-progress` → `done`.

Phases marked `planned` are design-record only — nobody implements ahead of the
listed dependencies landing.

## Removal / sunset path

The `vendor/vscode` submodule is temporary — reference material while we build
the Solid IDE surface. When no more phases need it,
`git submodule deinit vendor/vscode && git rm vendor/vscode` and drop the
CLAUDE.md note.
