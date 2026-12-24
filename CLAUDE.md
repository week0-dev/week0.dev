# CLAUDE.md — build & test reference

Terse pointers for agent work. The user-facing readme lives in `readme.md`; this
file is agent-only.

## Terminology

The site is **one course** (week0). It is composed of **units** (top-level
sections under `content/units/NN-*/` — e.g. "Java foundations"), which contain
**chapters** (`NN-*/MM-*/` — e.g. "The basics"), which contain **lessons**
(`NN-*/MM-*/PP-*/` — e.g. "Drive Gus to the goal"). Lesson IDs are written
`<unit>/<chapter>/<lesson>` (see
`packages/metadata/src/lesson-ids.generated.ts`). Use this vocabulary
consistently — no "module", "section", "topic", "course" (except for the site as
a whole), "track", etc. Correct the user if they use one of these terms, they
are stupid and forget sometimes.

## Multi-agent workflow

You are one of several agents working in this repo concurrently. The working
tree may contain uncommitted changes you did not make — from the user or from
another agent mid-task. Treat those changes as someone else's in-progress work.

- Don't touch active changes that aren't part of your task. Don't "fix", revert,
  reformat, reorganize, or clean them up in passing.
- Never run `git stash` (or any variant — `stash push/pop/apply/drop`,
  `stash -u`). It silently hides another agent's work and can lose it. Same goes
  for `git reset --hard`, `git checkout -- <file>`, `git clean`, or overwriting
  a file that has unstaged edits.
- If unrelated in-progress changes block your task: **stop and report** — which
  files, what you see, what you were about to do — and wait. Don't invent a
  workaround.

## Commits

AI attribution lives only in git-ai, never in commit messages. Don't add Claude
(or any AI assistant) as a co-author or committer: no `Co-Authored-By: Claude …`
trailer, no `🤖 Generated with Claude Code` footer, no session links, nothing of
the sort.

git-ai records AI-written lines automatically as git notes in `refs/notes/ai`
and pushes them alongside commits. Those notes are expected; don't delete,
rewrite, or hand-edit them.

## Moving files

Any `git mv`, folder rename, or Write-under-new-path that changes the location
of something another file might import is an **import target move**. Before you
run it:

- **Warn the user in chat** — one line naming the file(s) you're about to move
  and that you're about to scan for inbound references. Don't skip this, even if
  the move looks trivial.
- **Grep for relative imports pointing at the old location.** For a folder under
  `content/units/NN-x/MM-y/`, siblings import across chapters via
  `../../MM-y/...` and across units via `../../../MM-y/...`. `tsc` does **not**
  catch dangling `.png` / asset imports — only Vite's import-analysis at
  build/dev time does.
  ```sh
  grep -rn 'from "\.\./\.\./' content/units/<old-path>/
  grep -rn 'from "\.\./\.\./\.\./' content/units/<old-path>/
  grep -rn 'src="\|href="' content/units/<old-path>/   # asset refs
  ```
- Also grep for string references (lesson IDs, unit IDs) across `content/`,
  `web/src/`, `packages/`.
- After the move, don't declare it done on `tsc` alone. Run the dev server
  (`just dev`) or `pnpm --filter week0-web build` so Vite re-resolves imports.

## Markdown projection

Any time you need plain-markdown output from MDX or a Solid component tree (e.g.
an `.md` route handler, the `/llms.txt` builder, anything a "Copy as LLM prompt"
button fetches), go through **`renderToMarkdown` from `@week0/markdown`**. It
wraps the component in `MarkdownRenderContext`, SSR-renders it, and converts the
HTML via `htmlToMarkdown`. Pass a thunk so you can wrap in your own providers
inline:

```ts
import { renderToMarkdown } from "@week0/markdown";

const md = await renderToMarkdown(() => <Body />);
const md = await renderToMarkdown(() => (
  <CitationsProvider>
    <Body />
    <CitationList />
  </CitationsProvider>
));
```

Don't hand-roll `renderToStringAsync` + `htmlToMarkdown` at call sites, and
don't try to stash raw MDX source on the content index (`.mdx?raw` doesn't
survive the Cloudflare worker env runner — `md-raw` only handles `.md`).

**Callouts** (Opinion / Note / Warn / Tip) are authored as sentinel blockquotes,
not JSX — a `remarkCallouts` plugin (also exported from `@week0/markdown`, wired
in `web/vite.config.ts`) rewrites qualifying blockquotes into
`<Callout kind="…">` MDX JSX nodes:

```md
> week0:opinion
>
> Static types catch the bugs you'd never find in review.
```

Kinds: `note`, `warn`, `tip`, `opinion`. The sentinel must be the first line of
the blockquote. Everything after is normal markdown (headings, lists, emphasis —
remark parses it). Don't reach for `<Callout>` JSX in authored MDX.

The full author-facing reference for our MDX variant — pipeline plugins, every
registered component, how `.md` / `/llms.txt` projections render bodies, how to
add a new callout kind — lives at
`content/units/99-behind-week0/03-authoring/01-our-mdx-variant/body.en.mdx`
(published at `/en/units/behind-week0/authoring/our-mdx-variant`). Treat that
lesson as the source of truth for authoring conventions; keep it in sync if you
change the pipeline.

## Component ownership

New UI components go in `packages/ui` (workspace package `@week0/ui`).
Components there must be **headless**: props in, JSX out — no context reads, no
server function calls, no router/auth imports. Layout wiring, data fetching, and
app-specific chrome stay in `web/` (or `content/` for lesson-authored pieces).
If a component needs context, keep the headless version in `packages/ui` and put
a thin `<AppFoo/>` wrapper in `web/` that reads the context and passes data
down. The virtual filesystem interface (editor files, compiler inputs,
persistence, replay sink) lives in `packages/vfs` — don't invent another
`Record<string, string>` shape.

## Package conventions

Each workspace package exports a single `.` entry (`./src/index.ts`). Add a
subpath export only when one of these applies:

- **Server-only boundary** — module pulls wasm, Node APIs, Workers bindings, or
  large server deps that must not leak into client bundles. Name it `./server`,
  `./render`, `./worker`. The root `.` stays client-safe and documents the split
  (see `packages/og/src/index.ts` for the canonical rationale comment).
- **Build-time boundary** — imported only from tooling configs
  (`vite.config.ts`, `.storybook/`, `drizzle.config.ts`, `vitest.config.ts`) —
  never from app code. Name it `./vite`, `./storybook`, `./bench`.
- **Resource-type split** — non-TS entry (CSS, SVG, raw asset URL) that can't
  share a module with code. Put the file extension in the key: `./css`,
  `./tile-field.svg`.
- **Large opt-in surface** — significant code weight (Monaco wrapper, big
  codegen output) where typical consumers shouldn't pay for the whole barrel.
  Prefer collapsing unless you can measure the bundle impact.

Subpaths that just organize exports within a package belong in the root barrel —
if naming gets awkward, split the package rather than proliferate subpaths. A
reader scanning `package.json` should be able to see the categorical reason for
every subpath at a glance.

## Lesson content

Everything under `/content` is authored pedagogy — prose, examples,
explanations, exercise copy, ordering of ideas. **Agents must not change it.**
Allowed: file organization (renames, moves, splits), wiring new components into
existing content, fixing import paths after a rename, updating frontmatter
required by new tooling, and dropping in Lorem Ipsum as filler when the author
asks for it (layout work, screenshots, seeding a new lesson's body). Not
allowed: rewording, restructuring arguments, "clarifying" explanations,
adding/removing examples, changing exercise difficulty or solutions, trimming
for concision. If something in `/content` looks wrong, flag it in chat — don't
edit it. The author owns the voice and the curriculum.

**Exception:** `content/units/99-behind-week0/` holds reference docs (authoring
pipeline, component ownership, course plan, translation) that are **both agent-
and human-facing** — they live in the content tree so they're published on the
site alongside the lessons, and they're the source of truth for contributors and
agents. Treat these like `docs/`: edit freely to keep them in sync with the
code, but write for a human contributor audience (not internal shorthand). Alert
when you make these changes so human contributors can still fine tune for the
audience.

## Starter & completed-project Gradle builds

`content/starters/` and `content/completed-projects/` are each self-contained
Gradle builds so authors can compile, run, and format starter/reference code
locally outside the Vite/Worker stack. They share the same shape:

- Daemon JVM pinned to 25 via `gradle/gradle-daemon-jvm.properties`
  (`toolchainVersion=25`). Java toolchain (`JavaLanguageVersion.of(25)`) and
  spotless `8.4.0`'s bundled `googleJavaFormat()` both expect JDK 25 internals —
  mismatched daemon JVMs will fail with `NoSuchMethodError` out of
  `com.sun.tools.javac.util.Log$DeferredDiagnosticHandler`.
- Each root `build.gradle` only configures leaf subprojects (filter:
  `childProjects.isEmpty()` in `starters/`, `name.startsWith('stage-')` in
  `completed-projects/`). Implicit parent projects created from colon paths in
  `settings.gradle` stay unconfigured.
- Spotless pipeline is `googleJavaFormat()` → `leadingSpacesToTabs(2)` →
  trim/newline. The `(2)` matters: `googleJavaFormat` emits 2-space indent, so
  the default `leadingSpacesToTabs()` (4 spaces per tab) would collapse the
  first level entirely and leave `class` and `public static void main`
  flush-left.
- Only Java-containing starters are listed in `starters/settings.gradle`
  (`markdown-intro`, `wire-blank`, `wpi-base` have no `Main.java` and are
  skipped). Spotless is deliberately **not applied** to any leaf whose parent is
  `02-java-foundations`, because that unit's starters carry intentional
  whitespace for `week0:hideAbove` / `week0:hideBelow` region markers the
  formatter would mangle.

Reformatting starter/reference `.java` is a tooling-driven mechanical change and
is allowed under the "Lesson content" exception list; rewording any `readme.md`
under these trees is not.

## Web IDE direction

The project is progressively becoming a web IDE whose graduation target is
desktop VS Code. The commitment is **Solid-native implementations, VS Code's
source as a reference document.** Not imports, not
`@codingame/monaco-vscode-api`, not an extension host. Monaco (the editor
widget) stays; everything around it we build ourselves in Solid, reading VS
Code's source for UX details and vendoring small pure utilities (fuzzy match,
keybinding parsing, URI, path) file-by-file when a phase needs them. Long-form
roadmap in `docs/agent-output/plans/README.md`.

## Theming (colors)

All UI color comes from palette roles defined in `web/src/styles.css`. The
`@theme` block there maps `--palette-*` CSS vars to Tailwind utilities; the
palette itself is swapped at runtime by `@week0/themes` (`applyPalette`), which
writes `[data-palette="…"]` blocks. Light/dark is just two palettes.

**Don't use raw color utilities** (`bg-white`, `text-black`, `ring-black/10`,
`bg-neutral-800`, etc.) in components or lessons — they bypass the palette and
break in dark mode or non-default palettes. Reach for:

- Chrome: `bg-background`, `bg-background-offset`, `text-primary`,
  `text-foreground-muted`, `text-foreground-subtle`, `border-background-offset`.
- Semantic: `text-accent-primary` (primary action/link), `text-accent-danger`
  (destructive), `text-diagnostic-{error,warning,info,hint,success}`.
- Editor/token roles: `bg-editor-background`, `text-token-keyword`,
  `text-token-string`, `text-token-number`, `text-token-comment`,
  `text-token-function`, `text-token-type`, `text-token-variable`,
  `text-token-operator`.

`@theme { --color-*: initial; }` deliberately wipes the entire color namespace,
so Tailwind's built-in color utilities (`bg-black`, `shadow-black/50`,
`ring-white/20`, `border-neutral-800`, etc.) all resolve to `initial` /
transparent. **They render nothing.** For palette-tracking color, use the role
utilities above. For things that are genuinely theme-independent (modal scrim,
drop shadow — depth cues, not palette concerns), use an inline
`style={{ "background-color": "rgba(…)" }}` or `box-shadow` with a literal rgba;
don't reach for the Tailwind color classes that look like they'd work. If no
existing role fits for a palette-tracking need, add one in `styles.css` and the
themes package — don't invent a one-off hex.

See the top of `web/src/styles.css` for the full role list and the reasoning
behind absent aliases (`red`/`blue`/`green` were removed as ambiguous).

## Logging

All logs go through `@week0/logging`. One pino instance, one config, one place
to change transports and levels.

- Import the singleton: `import { logger } from "@week0/logging"`.
- Tag every module with a scope via `.child({ scope: "<name>" })` at the top of
  the file; use the scoped logger from there. Scope names are the feature area,
  not the file path (e.g. `"og"`, `"auth"`, `"bundles"`).
- Don't import `pino` directly in app code, and don't add it to a package's
  dependencies — only `@week0/logging` owns pino.
- **Always use the logger.** No `console.log`/`console.warn`/`console.error` —
  not in server code, not in CLI/codegen scripts (`scripts/`,
  `packages/*/scripts/`, `packages/bundling/`, etc.), not in browser components.
  Use `logger.debug` for diagnostics and `logger.info`/`.warn`/`.error` for
  anything a human will want to grep. Pass errors as `{ err }` — pino's
  serializer renders the stack.
- Prod clients are stubbed at `warn` — `trace`/`debug`/`info` calls are dropped
  by pino before the record is built, so there's no DevTools noise for end
  users. Dev stays at `debug` everywhere; server prod stays at `info` so Workers
  logs keep that granularity. Node TTY (interactive CLI runs) is also `debug` so
  build-script diagnostics show up. Write `info` calls freely on the server; on
  client code assume anything below `warn` won't ship.
- Pretty-printing is automatic in a Node terminal: the logger wires
  `pino-pretty` as a worker-thread transport when `process.stdout.isTTY`, so
  `just codegen`, the bundling CLI, and `tsx scripts/*.ts` all render colorized
  output without a pipe. Non-TTY Node (CI, log collectors) keeps JSON.
  `web/package.json`'s `dev` script still pipes Vite output through the
  pino-pretty CLI — that's for Vite's own stdout, not the logger.

## Repo shape

- pnpm workspace. `pnpm-workspace.yaml` lists `web`, `packages/*`, and
  `packages/webassembly/*`.
- `justfile` orchestrates Rust + JS + Gradle builds. Use `just` for the full
  flow, `pnpm --filter <pkg>` for targeted work.
- `just dev` (and `pnpm --filter week0-web dev`) must run on port **5173**.
  Don't let Vite auto-pick another port — the Playwright config, Paraglide
  origin, and the pnpm patch on `@tanstack/start-client-core` all assume it. If
  5173 is busy, free it (find the existing dev server) rather than running on a
  different port.
- `crates/ristretto/` is a git submodule pointing at **our fork** of ristretto.
  Treat it as read-only by default: **verify with the user before changing
  anything in it**, and avoid changes when at all possible — every patch we
  carry against upstream is maintenance cost. If a change seems unavoidable,
  make the case in chat first (what needs to change in the VM specifically, why
  the fix can't live in `crates/runtime/` or on the JS side, whether it can be
  upstreamed instead), and wait for approval before editing.
- `crates/compiler`: ristretto-backed Rust compiler + runtime (target
  `wasm32-wasip2`).
- `vendor/teavm-javac/` is a git submodule of `konsoletyper/teavm-javac`.
  `just build-teavm-wasm` runs Gradle inside the submodule to produce
  `compiler.wasm` + classlib bins and stages them into
  `packages/webassembly/teavm-compiler/dist/`. First build downloads OpenJDK 25
  langtools (~100 MB) via the submodule's `jdk.revision` pin; subsequent builds
  use Gradle's cache. `just stage-teavm` instead fetches the last
  `upload-teavm`'d build from R2 — use it for fresh clones or CI. WASM-GC
  requires Chrome 119+ / Firefox 120+.
- `packages/webassembly/runtime/`: JS wrapper around the ristretto wasm
  artifact. Workspace package `@week0/runtime`.
- `packages/webassembly/teavm-compiler/`: raw TeaVM javac artifacts staged by
  `packages/bundling` (`just build-teavm-wasm` for a local build;
  `just stage-teavm` for an R2 pull). Workspace package `@week0/teavm-compiler`.
  No `build` script of its own — the justfile drives staging from R2 or a local
  Gradle build in the submodule via the bundling CLI.
- `packages/execution/`: `@week0/execution`. The compile/run pipeline that wires
  `@week0/runtime` (ristretto) and `@week0/teavm-compiler` to a VFS. Owns the
  Web Worker entry (`./worker`), `spawn-inner`, and the bench harness
  (`./bench`).
- `packages/editor/`: `@week0/editor`. The lesson-editor surface — `CodeEditor`
  (Monaco wrapper), `Mdx` provider, `Panels`, and the per-variant UIs
  (`reading`, `code-runner`, `quiz`, `wire`, `simulate`). Composes
  `@week0/workbench`, `ui`, `vfs`, `hardware`, `execution`, `events`.
- `packages/workbench/`: `@week0/workbench`. The shared resizable-pane/tab shell
  every variant renders inside. Headless-ish (context + types); its stories live
  under the shared web Storybook on port 6006 and its Playwright specs under
  `packages/workbench/e2e/` boot that same Storybook.
- `packages/hardware/`: `@week0/hardware`. Circuit data model, canvas, device
  caricatures, wire routing (`libavoid-js`). Backs the Wire and Simulate
  variants.
- `packages/metadata/`: `@week0/metadata`. Codegen'd lesson metadata — IDs,
  naming, sizes, lesson tree. `pnpm --filter @week0/metadata codegen`
  regenerates `src/lesson-ids.generated.ts`.
- `packages/db/`: `@week0/db`. Drizzle schema, data access, and the better-auth
  server glue. **The schema lives here** (`src/schema/*`), but
  `drizzle.config.ts` and the generated migration SQL both live in `web/`
  (`web/drizzle/`, pointed at `../packages/db/src/schema/index.ts`), because
  `wrangler d1 migrations apply` has to run against `web/wrangler.jsonc`. Edit
  schema in this package, then run `pnpm db:generate` + `pnpm db:migrate` from
  `web/`.
- `packages/logging/`: `@week0/logging`. Pino-backed structured logger —
  singleton `logger` + `child(bindings)` helper. Owns the only pino dependency
  in the repo; picks `level` from (dev, browser, server) — browser prod is
  stubbed at `warn`, server prod at `info`, dev at `debug`. Pretty-prints via
  `browser.write` in the client. See the Logging section above for usage rules.
- `web/`: TanStack **Solid** Start app on Cloudflare Workers (not React).

## First-run

```sh
just            # install JS deps + build Rust→wasm→JS compiler
just dev        # pnpm --filter week0-web dev (port 5173)
```

Prereqs: Rust with `wasm32-wasip2` target, Node LTS, pnpm, just, ImageMagick,
**JDK 25**. Java 25 is used uniformly: `vendor/allwpilib` compiles with
`--release 25` (see `vendor/allwpilib/build.gradle:184` and its `README.md:46`
requirement), `vendor/teavm-javac` downloads its own JDK 25 langtools, and the
standalone Gradle builds under `content/starters/` and
`content/completed-projects/` pin both their Java toolchain
(`JavaLanguageVersion.of(25)`) and the daemon JVM (`toolchainVersion=25` in
`gradle/gradle-daemon-jvm.properties`). Probed at
`/usr/lib/jvm/java-25-openjdk`; override with `WPILIB_JDK_HOME` or
`TEAVM_JDK_HOME`. `build-teavm.ts` keeps JDK 21 as a last-resort launcher
fallback — teavm-javac ships its own JDK 25 langtools, so the host just needs a
Gradle-parseable JVM.

The root `pnpm install` also wires a Husky `pre-commit` hook that runs
`just check-format` (Rust + Prettier). Bypass with `git commit --no-verify` only
when you have a real reason.

## pnpm specifics

- Workspace root `pnpm install`; most commands scope with
  `pnpm --filter week0-web <cmd>` or `pnpm --filter @week0/compiler <cmd>`.
- `pnpm add <pkg>` from inside `web/` installs into the `web` package.
- `pnpm-workspace.yaml` has an `allowBuilds` list for native postinstalls
  (esbuild, sharp, workerd). Adding another native dep → add it here or
  `pnpm approve` after a warning.
- Lockfile lives at the **workspace root** (`pnpm-lock.yaml`), not `web/`.
- Agent skills warning (`@tanstack/solid-router`, `@tanstack/solid-start`) is
  benign — pnpm's supply-chain policy prompts. Run `pnpm approve` once if the
  user wants it silenced.
- **Patched dep**: `@tanstack/start-client-core` — see
  `patches/@tanstack__start-client-core.patch`, registered in
  `pnpm-workspace.yaml` under `patchedDependencies`. Required for Paraglide
  locale prefixes to hydrate correctly.

## web/ — scripts

From `web/`:

| Script                              | What                                                                                                                                                                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                          | Vite dev server + Cloudflare Workers runtime (workerd). Port 5173.                                                                                                                                                                          |
| `pnpm build`                        | Vite build; outputs `dist/client` + `dist/server`.                                                                                                                                                                                          |
| `pnpm typecheck`                    | `tsc --noEmit`.                                                                                                                                                                                                                             |
| `pnpm test`                         | Vitest, runs tests in `tests/**/*.test.ts` under the Cloudflare miniflare env. Also runs the storybook project (see below).                                                                                                                 |
| `pnpm test:pipeline`                | Browser-mode Vitest (Playwright + Chromium) that exercises the real compile/run pipeline — same Vite graph as the Web Worker bundle. JDK tarball served locally via `/__fixtures__/jdk/...`; run once online to warm `web/.cache/bundles/`. |
| `pnpm test:bench`                   | Same browser-mode setup as `test:pipeline` but iterates benchmark workloads; slower. `--browser.headless=false` lets you attach DevTools and read `lr:exec:*` performance marks.                                                            |
| `pnpm test:e2e`                     | Playwright against the dev server. See e2e section.                                                                                                                                                                                         |
| `pnpm test:e2e:ui`                  | Playwright UI runner.                                                                                                                                                                                                                       |
| `pnpm deploy` / `deploy:production` | `pnpm build && wrangler deploy [--env production]`.                                                                                                                                                                                         |
| `pnpm db:generate`                  | Drizzle Kit generates migrations. Schema source: `packages/db/src/schema/index.ts`; migrations out: `web/drizzle/`.                                                                                                                         |
| `pnpm db:migrate`                   | Apply D1 migrations locally (miniflare).                                                                                                                                                                                                    |
| `pnpm db:migrate:remote`            | Apply D1 migrations to the preview D1 (`--env preview`). Hits the real preview DB — only run when you mean to.                                                                                                                              |

Storybook lives in its own package. From the workspace root:

| Script                                           | What                                                    |
| ------------------------------------------------ | ------------------------------------------------------- |
| `pnpm --filter @week0/storybook storybook`       | Dev server on port 6006.                                |
| `pnpm --filter @week0/storybook build-storybook` | Static build to `packages/storybook/storybook-static/`. |
| `pnpm --filter @week0/storybook deploy`          | Build + `wrangler deploy` to `learnrobotics-storybook`. |
| `pnpm --filter @week0/storybook test`            | Vitest browser-mode, running each story as a test.      |

## Environments & local R2

- Three envs, keyed by `ENVIRONMENT` in `wrangler.jsonc`: `development`
  (top-level block, what `pnpm dev` uses), `preview` (`env.preview`, deployed to
  preview.week0.dev), `production` (`env.production`, deployed to week0.dev).
  The "Alpha" badge users see on prod is the paraglide message
  `env_badge_production` — a product-version label, not an env identifier.
- Import `getEnvironment(env)` / `isLocal(env)` from `@week0/utils/environment`
  for any env-dependent branch. Don't compare `env.ENVIRONMENT` string-wise; the
  util throws on unknown values so new envs fail loud instead of silently
  falling through.
- `pnpm deploy` is explicit: `wrangler deploy --env preview`.
  `pnpm deploy:production` is `--env production`. There is no bare
  `wrangler deploy` target; the top-level config is for `pnpm dev` only.
- **Local R2**: `pnpm dev` picks up miniflare's local R2 emulator at
  `web/.wrangler/state/v3/r2/`. The bundles route (`/api/bundles/*`) reads
  through the `env.R2` binding when `isLocal(env)` so first-time contributors
  don't need real R2 creds. Run `just seed-local-r2` once after cloning (and
  again when a bundle pin bumps) — it caches each bundle at
  `web/.cache/bundles/<kind>-<pin>.tar.gz` and pushes into miniflare via
  `wrangler r2 object put --local --remote=false`.
- Preview + production deployments keep presigning + 302 to R2 directly — no
  Worker proxying of big tarballs.

## Server entry (important)

`wrangler.jsonc` `main` → `./src/ssr.tsx`. **Do not change this back to
`@tanstack/solid-start/server-entry`** — `ssr.tsx` wraps the Solid Start fetch
handler with `paraglideMiddleware` so locale prefix stripping works. The default
entry bypasses it and `/en`, `/pirate` will 404.

## i18n (Paraglide)

- Config: `web/project.inlang/settings.json`. Locales: `en`, `pirate`.
- Messages: `web/messages/{en,pirate}.json` (human-edited; compiled into
  `web/src/paraglide/` by the Vite plugin; the directory is git-ignored).
- Strategy in `vite.config.ts`:
  `["url", "cookie", "preferredLanguage", "baseLocale"]`. Localized URLs:
  `/en/...`, `/pirate/...`.
- Access pattern in components: `import { m } from "~/paraglide/messages"` →
  `m.<id>()`. For links: `import { localizeHref } from "~/paraglide/runtime"`
  then `href={localizeHref("/path")}`. TanStack **Solid** Router has no
  `rewrite` option, so there's no automatic link rewriting — do it at the call
  site.
- Programmatic navigation across locales: use
  `window.location.href = localizeHref("/path")` (not `useNavigate`), because
  the router's route tree is un-prefixed while the URL must be prefixed.
- **Client router basepath**: `src/router.tsx` sets
  `basepath: ``/${getLocale()}``` so the Solid Router sees the locale prefix as its mount point. Requires the pnpm patch on `@tanstack/start-client-core`
  (see pnpm specifics).

## Storybook

- Package: `@week0/storybook` under `packages/storybook/`. Dev on port 6006
  (`pnpm --filter @week0/storybook storybook`). Static build + `wrangler deploy`
  via `pnpm --filter @week0/storybook deploy` ship to `learnrobotics-storybook`.
- Framework: `storybook-solidjs-vite`.
- Config: `packages/storybook/.storybook/{main.ts,preview.tsx}`. The `stories`
  globs cover every package story (ui, hardware, workbench, editor, markdown,
  practice-field, quiz, 2d-visualizations, alu-74181). Web-app stories
  (`web/src/components/**/*.stories.*`) are deliberately NOT globbed — they
  reach server-only code via `@week0/db`'s session module (which imports
  `@tanstack/solid-start/server`), dragging Workers virtuals + TanStack Start
  runtime into Rollup. Their shared decorators still live at
  `web/src/stories/decorators.tsx` with fixtures under `web/src/stories/assets/`
  so if the server coupling in `@week0/db` is ever split (type-only barrel +
  separate runtime), the glob can be re-added in `main.ts` without further
  changes.
- Vite config: `packages/storybook/vite.config.ts` is deliberately minimal —
  `solid`, `tailwindcss`, `i18nVitePlugin`, and `mdxVitePlugin` from
  `@week0/markdown/vite`. It does **not** load web's `tanstackStart`,
  `cloudflare`, or `VitePWA` plugins; those break Storybook and are app-only.
  `preview.tsx`'s `~/styles.css` resolves via a `resolve.alias["~"]` pointing at
  `web/src/` (palette + Tailwind `@source` globs still live there).
- `packages/workbench`'s Playwright e2e specs (`packages/workbench/e2e/`) boot
  this Storybook via its `webServer` command
  (`pnpm --filter @week0/storybook storybook`).
- Addons currently wired: `@chromatic-com/storybook`, `@storybook/addon-vitest`,
  `@storybook/addon-a11y`, `@storybook/addon-mcp`, `@storybook/addon-themes`.
- `@storybook/addon-docs` is **deliberately omitted** — it globally hooks `.mdx`
  in Storybook's Vite dev server and double-compiles lesson content that's
  eager-imported through `@week0/content`. See the comment in `main.ts` before
  re-adding it.
- Vitest browser-mode runs each story as a test via
  `@storybook/addon-vitest/vitest-plugin`, wired in
  `packages/storybook/vitest.config.ts`. Invoke with
  `pnpm --filter @week0/storybook test`. Web's own vitest run no longer carries
  the Storybook project.
- Context on the Solid server-vs-client build condition that bit an earlier
  Button story:
  [docs/agent-output/vite-cloudflare-solid-jsx-bug.md](docs/agent-output/vite-cloudflare-solid-jsx-bug.md).

## Playwright (e2e)

**Frontend changes must be verified with Playwright.** Type checks and unit
tests don't exercise the running app — if you touch a route, component, or
anything a user clicks, either add/extend a spec in `web/e2e/` and run
`pnpm --filter week0-web test:e2e`, or drive the dev server through Playwright
manually. Don't call a frontend change done because `tsc` and `vitest` passed.

- Config: `web/playwright.config.ts`. Chromium project only.
  `webServer: { command: "pnpm dev", url: http://localhost:5173, reuseExistingServer: !CI }`.
- Specs: `web/e2e/*.spec.ts`. Vitest excludes this dir (`vitest.config.ts` →
  `test.exclude`), so there's no double-pickup.
- Browsers install into `~/.cache/ms-playwright`. On this box Playwright falls
  back to the Ubuntu 24.04 build — that's expected (Arch isn't an officially
  supported target).
- Tests run with JS on (default). Includes an interactive
  `client-side nav keeps locale prefix` test that exercises a hydrated click. If
  that one starts failing after a dep upgrade, suspect the
  `@tanstack/start-client-core` patch (see pnpm specifics).

## Agent docs

Long-form findings live in `docs/agent-output/`. Add new ones there rather than
inflating this file. Keep this file to pointers.

Multi-phase plans live under `docs/agent-output/plans/`. Start at
`docs/agent-output/plans/README.md` — it's the index with phase order, status,
dependency diagram. Each `0N-*.md` is one phase's long-form plan (scope, files,
verification). Re-plan with the user before executing any phase.
