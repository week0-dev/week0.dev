# Zed MDX import resolution

One-time setup to get autocomplete / go-to-definition / "unresolved import"
diagnostics on the `import` statements at the top of `.mdx` files under
`content/`.

## What's already wired

- `content/package.json` pulls in `@mdx-js/typescript-plugin` as a devDep.
- `content/tsconfig.json` registers the plugin and includes `**/*.mdx`, so
  `tsserver` parses the component script blocks.
- `.zed/settings.json` routes the `MDX` language to `mdx-analyzer` +
  `typescript-language-server`.

## Per-dev setup (not committable)

1. Open Zed's Extensions pane (`cmd/ctrl-shift-x`) and install **MDX**. It
   bundles `@mdx-js/language-server`, which pairs with the TS plugin.
2. Restart Zed or reopen the project so the language registration picks up.
3. Open any `content/units/**/body.en.mdx` file. Hover an identifier in an
   `import` line — you should get a TS hover card. `cmd/ctrl-click` jumps to
   source.

## Troubleshooting

- **No hover / no diagnostics** — check that Zed's status bar reports the file
  language as "MDX" (not "Markdown"). If it's "Markdown", the extension didn't
  load; reinstall it.
- **"Cannot find module '@week0/ui'"** — Zed is probably using its bundled TS
  instead of the workspace's. Run `pnpm install` at the repo root, then restart
  Zed.
- **Plugin crashes silently** — `@mdx-js/typescript-plugin@0.1.4` has a
  `typescript <7` peer via `@volar/*`. Content currently runs TypeScript 7.0.2;
  if the plugin breaks, pin content's typescript back to a `^6` line until the
  plugin ships a TS7-compatible release.

## Why not just the TS plugin alone?

The plugin teaches `tsserver` about `.mdx`, but Zed still needs to _route_
`.mdx` to the TS language server. The MDX Zed extension provides that routing
plus MDX-aware syntax highlighting and prose diagnostics. Together they give the
same editing experience VS Code's MDX extension offers.
