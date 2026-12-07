# Phase 6 — Preferences UI

**Status:** planned
**Depends on:** phase 1 (palette catalog drives theme picker), phase 3 (keybinding link)
**Parallelizable with:** phase 2 and beyond; can ship as soon as phase 1 lands with keybindings stub

## Context

Minimal, honest settings. Teaches Java, doesn't configure an IDE. The current
`web/src/routes/settings.tsx` already covers theme + tab size + markdown-copy
toggle + lesson progress + system prompts. This phase grows it one section
per new setting, plus a palette-aware theme picker driven by
`@week0/theme`'s catalog.

**Not a VS Code-style settings editor.** No search, no categories, no
"Also available via JSON." Just labeled form inputs.

## Exposed settings — full target table

| Setting                            | Type                            | Default                        | Status                     | Why                                                                                                     |
| ---------------------------------- | ------------------------------- | ------------------------------ | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `theme`                            | `"light" \| "dark" \| "system"` | `system`                       | Exists                     | Already via `useTheme`. Keep.                                                                           |
| `monacoTheme`                      | palette id (from catalog)       | `null` (auto from `theme`)     | Exists; rewires in phase 1 | After phase 1, palette id replaces Monaco theme name. Existing "editor theme" button list is the shape. |
| `tabSize`                          | `2 \| 4 \| 8`                   | `4`                            | Exists                     | Already via `useTabSize`. Keep.                                                                         |
| `fontSize`                         | number (10–24)                  | `13`                           | New                        | Accessibility. Monaco `editor.fontSize` passthrough.                                                    |
| `wordWrap`                         | `"on" \| "off"`                 | `on`                           | New                        | Small screens. Monaco `editor.wordWrap` passthrough.                                                    |
| `formatOnSave`                     | boolean                         | `true`                         | New                        | Prettier + prettier-plugin-java already in editor package. Wire to save/autosave tick.                  |
| `showMarkdownCopy`                 | boolean                         | `true`                         | Exists                     | Keep.                                                                                                   |
| `keybindings`                      | `Record<commandId, chord>`      | `{}` (overrides over defaults) | New                        | Owned by `@week0/keybindings`. Its own UI, linked from here.                                            |
| `systemPrompt`, `codeSystemPrompt` | text                            | `""`                           | Exists                     | Keep.                                                                                                   |

**Not exposing:** font family, minimap, autosave interval, insert-spaces-vs-tabs,
rulers, bracket-pair colorization, any of VS Code's 2000+ `editor.*` knobs.

## Storage

Existing `user_config` schema: one row per user, columns per setting. New
settings → new columns + migrations when they land. No JSON blob.

Migrations to add in this phase:

- `font_size integer` default 13
- `word_wrap text` default `'on'`
- `format_on_save integer` (bool) default 1
- `keybindings text` (JSON) nullable

All in one migration file; small.

## UI

Form at `web/src/routes/settings.tsx`. New sections added in order:

1. **Appearance** — theme + Monaco theme picker (reads palette catalog).
2. **Editor** — font size, word wrap, tab size, format on save.
3. **Keybindings** — link to `<KeybindingEditor>` from `@week0/keybindings`
   rendered inline or in a modal (TBD at implementation; probably inline for
   discoverability).
4. **Interface** — markdown copy toggle, existing system prompts.
5. **Danger zone** — clear lesson progress (existing).

Each setting two-way-bound to a `@week0/db` pref hook. Debounced
writes where the input is scalar (font size slider); immediate on toggle.

## Files touched

- `web/src/routes/settings.tsx` — expanded with new sections.
- `packages/db/src/schema/users.ts` — new columns.
- `packages/db/src/data/session.ts` — read + write for new fields.
- `packages/db/src/contexts/user.tsx` — new accessor hooks
  (`useFontSize`, `useWordWrap`, `useFormatOnSave`).
- `web/src/server/session.ts` — new server fns (validator + persistence).
- New migration file under `web/drizzle/`.
- Variants/panes that need `fontSize` / `wordWrap` / `formatOnSave`:
  `packages/editor/src/CodeEditor/*` reads them and passes to Monaco or
  the format button.

## Verification

1. Fresh user: all defaults applied; Monaco renders at 13px with word wrap on.
2. Change each setting; reload page; value persists.
3. `KeybindingEditor` modal/section mounts correctly, binds + unbinds without
   leaving the settings route.
4. `pnpm --filter week0-web test:e2e --grep "compiles hello-world"`
   still passes.
5. Storybook: existing settings stories (if any) still pass; new
   `SettingsForm.stories.tsx` covers each section.

## Out of scope for this phase

- Export / import of all settings as a single file. User-portable keybindings
  are exported via `@week0/keybindings`'s own JSON format; everything
  else is small enough to re-enter on another device.
- Settings sync across devices (would need accounts + a sync protocol; D1
  already backs the row, so the authenticated user is already synced by
  virtue of login — nothing extra to build).
- A VS Code-style settings search.
- Theme preview mode (hover a theme to see it apply temporarily). Future.
