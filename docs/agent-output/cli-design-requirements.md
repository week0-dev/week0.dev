# CLI + package-manager library — design requirements

Distilled from the conversation that produced the plan at
`~/.claude/plans/i-want-to-set-iridescent-marshmallow.md`. These are the "what
must be true" constraints any implementation must satisfy — scope, invariants,
interface contracts, data shapes — separate from the "how we'll build it"
sequencing of the plan.

## 1. Problem statement

### 1.1 Script sprawl

Repo orchestration is scattered with no shared surface:

- `scripts/*.ts` — 4 loose top-level files (`codegen.ts`, `bundle-local.ts`,
  `dev.ts`, `upload-local-recordings.ts`); only the first three are wired into
  `justfile`, the fourth is reachable only by remembering the path.
- `packages/bundling/bin/cli.ts` — 23 subcommands (`build-*`, `upload-*`,
  `stage-*`, `publish-*`, `promote-prod`, `seed-local`) invoked via
  `pnpm tsx packages/bundling/bin/cli.ts <sub>`.
- Root `package.json` scripts (`generate:logos`, `prepare`).
- `justfile` recipes mixing TS dispatch with Rust/Gradle format targets.

No unified `--help`. No shared arg parsing. CLAUDE.md references
`just build-teavm-wasm` which no longer exists under that name. "Codegen sucks"
because it reruns regardless of whether inputs changed.

### 1.2 Bundle plumbing is spread with no abstraction

The code works, but it works across five packages with no single library owning
"fetch a bundle" or "publish a bundle":

- `@week0/bundling` — Node-side R2 client (`AwsClient`), key builders,
  `BundleProvider`, `dev-panel`. Also hosts the mega-CLI.
- `@week0/kv` — pin storage via `BundlesKv`, exhaustive `BUNDLE_KINDS` union.
- `@week0/offline/bundles` — client IDB cache, `getBundle`, `getBundleFile`,
  `bundleUrl`, in-flight dedup.
- `web/src/routes/api/bundles/manifest.ts` and
  `web/src/routes/api/bundles/$kind/$sha/$file.ts` — Worker routes: manifest
  JSON, file delivery (local passthrough vs. presigned 302).
- `web/src/server/r2.ts` — presigning cache (24-hour TTL minus 5-minute margin).

Adding a new bundle kind today means touching all of the above and the GitHub
Actions matrix. Each consumer re-discovers conventions. There is no answer to
"what is the one way to fetch a bundle?"

## 2. Scope

### 2.1 In scope

Two artifacts, built in sequence:

1. **Library (`@week0/bundles`)**: the package-manager abstraction. Owns bundle
   semantics, transport abstraction, pin facade, registry, build dispatch, and
   re-exports the client cache. Replaces `packages/bundling/`.
2. **CLI (`@week0/scripts`, binary `week0`)**: thin orchestration. Houses what's
   currently in `scripts/*.ts` plus the user-facing verbs of
   `packages/bundling/bin/cli.ts`. Delegates to the library.

### 2.2 Non-goals

- **Turborepo** or any other orchestrator. Separate initiative; this effort
  makes it cheaper later by giving every build one entry point.
- **`packages/codedoc`** (rushstack API extractor + Storybook + tabbed wrapper).
  Deferred to its own plan file.
- **Pin schema changes.** KV layout (`bundles:channels:<channel>:<kind>` → sha),
  channel names (`preview` / `prod`), namespace ID — all unchanged.
- **Frontend cache behavior changes.** IDB cache, in-flight dedup,
  `cache-control: public, max-age=31536000, immutable` on content-addressed
  URLs, SSR manifest injection into `sessionStorage.week0_bundles` — all
  unchanged.
- **Presigning behavior.** 24-hour TTL, 5-minute refresh margin, per-isolate
  cache — unchanged.
- **Root `package.json` scripts** (`generate:logos`, `prepare`) — untouched.
- **Service-worker surface.** `@week0/offline`'s SW integration stays put; the
  library re-exports, does not re-implement.
- **Rust/Gradle submodule contents.** `vendor/teavm-javac`, `vendor/allwpilib`,
  `crates/ristretto` are read as-is.

## 3. Consumers

The library has three (really four) classes of caller. Any API that can't be
used naturally from all of them is wrong.

1. **CLI (Node)** — `week0 bundle build/push/pull/stage/pin/promote`. Picks
   transport via `--local` flag or env; writes to stdout via `@week0/logging`;
   exits non-zero on failure.
2. **Server / Worker runtime** — route handlers under
   `web/src/routes/api/bundles/*` and SSR loaders. Transport is
   `isLocal(env) ? bindingTransport(env.R2) : awsClientTransport(...)`.
3. **Client (browser)** — `@week0/bundles/client` re-export of
   `@week0/offline/bundles`. Goes through `/api/bundles/...` URLs, backed by
   IDB.
4. **Dev-panel UI** — the in-app admin surface that inspects pins and bundle
   state. Reads from the library's pin facade, not from `BundlesKv` directly.

## 4. Data model

### 4.1 Bundle kind

Exhaustive union, defined in `@week0/kv/src/keys.ts`:

```ts
type BundleKind =
  "teavm" | "ristretto" | "jdk" | "wpilib" | "practice-field" | "models";
```

Library reuses this union; does not fork or alias it. Adding a kind edits one
file in `@week0/kv` plus the registry entry in `@week0/bundles`.

### 4.2 Registry entry — one spec per kind

Every kind declares all of:

- `kind` — the `BundleKind` literal.
- `r2Prefix` — the R2 key prefix (e.g. `"teavm"`, `"ristretto"`). Combined with
  sha and file name to form full keys: `${r2Prefix}/${sha}/${file}`.
- `localStagePath` — repo-relative directory where `stage` writes for local dev
  (e.g. `packages/webassembly/teavm-compiler/dist/`).
- `pinKind` — the KV key segment under `bundles:channels:<channel>:`. Usually
  equal to `kind` but kept as a separate field in case it ever diverges.
- `inlinedManifest` — the compile-time side:
  - `packagePath` — package whose `exports` surface vends the inlined artifacts.
  - `files` — which filenames in that package are inlined (globs allowed, e.g.
    `"*.d.ts"`).
- `remoteArtifacts` — the filenames that live in R2 only (`"compiler.wasm.gz"`,
  `"runtime.core.wasm"`, etc.). Validated against R2 object listings during
  publish.
- `build(ctx)` — the body currently in
  `packages/bundling/src/commands/build-<kind>.ts`, typed to a shared
  `BuildContext` input and returning `{ sha, artifacts, stagedTo[] }`.
- `whitelist` (optional) — an allow-list of filenames the Worker route handler
  accepts for this kind. Today this is hardcoded in
  `web/src/routes/api/bundles/$kind/$sha/$file.ts`; the registry becomes the
  source of truth.

### 4.3 Hybrid artifact model — concrete per-kind

Captures the user's phrasing: "typescript code sometimes bundles parts of the
library into the ts, and keeps the 100mb wasm in remote r2." Every current kind
has this split.

| Kind             | Inlined (bundled into JS at compile time)    | Remote (fetched at runtime from R2)                                                                       |
| ---------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `teavm`          | `compiler.wasm-runtime.js` (~100 KB JS shim) | `compiler.wasm.gz` (~1.6 MB), classlib `.bin.gz` files (~200 KB each)                                     |
| `ristretto`      | `runtime.js` shim + `*.d.ts` types           | `runtime.core.wasm`, `runtime.core2.wasm`, `runtime.core3.wasm`, `runtime.conditional-host-import-0.wasm` |
| `jdk`            | —                                            | Corretto archive, compile-time classlib `.bin.gz`                                                         |
| `wpilib`         | —                                            | `bundle.tar.gz` (JAR set)                                                                                 |
| `practice-field` | —                                            | `bundle.tar.gz` (JAR set)                                                                                 |
| `models`         | —                                            | `.glb` files (per-model, content-addressed)                                                               |

The registry's `inlinedManifest.files` and `remoteArtifacts` fields declare this
split explicitly. Build functions stage BOTH: inlined files into
`<package>/dist/` so Vite picks them up at build time, remote files into the
`localStagePath` for `wrangler r2 object put --local` to seed miniflare.

### 4.4 R2 key structure

`<r2Prefix>/<sha>/<file>` — no change. All artifacts content-addressed by sha256
(short form, matches current KV-stored shas). Objects served with
`cache-control: public, max-age=31536000, immutable` because URLs are
content-addressed.

### 4.5 Pin / channel structure

Unchanged:

- Key: `bundles:channels:<channel>:<kind>` where `channel ∈ {"preview", "prod"}`
  and `kind ∈ BundleKind`.
- Value: sha string.
- Namespace: `644df6cb7f4347c4b81ada39e859c635` across dev / preview / prod —
  channels differentiate via key, not namespace.

Promote (`preview → prod`) is an atomic read-all-then-write-all operation
already implemented in `BundlesKv.promoteAll`.

## 5. Interface contracts

### 5.1 Transport

```ts
interface Transport {
  put(key: string, body: Uint8Array | ReadableStream): Promise<void>;
  get(key: string): Promise<ReadableStream>;
  head(key: string): Promise<{ size: number; etag?: string } | null>;
  list(prefix: string): Promise<string[]>;
}
```

Three implementations ship with the library:

- `awsClientTransport(opts)` — Node + real R2 via `AwsClient`. Wraps existing
  `packages/bundling/src/r2.ts`.
- `wranglerTransport(opts)` — Node + local R2 emulator. Shells out to
  `wrangler r2 object put/get --local --remote=false --persist-to=<state-dir>`.
  Wraps the current `scripts/bundle-local.ts` logic.
- `bindingTransport(bucket: R2Bucket)` — Worker runtime via `env.R2`.

The browser transport is special: it goes through `/api/bundles/...` URLs and
the IDB cache in `@week0/offline`. Exposed via the `@week0/bundles/client`
re-export, not through the `Transport` interface — the layers below are not what
the client uses.

### 5.2 Pin store

```ts
type Channel = "preview" | "prod";

interface PinStore {
  get(channel: Channel, kind: BundleKind): Promise<string | null>;
  getManifest(channel: Channel): Promise<Record<BundleKind, string | null>>;
  set(channel: Channel, kind: BundleKind, sha: string): Promise<void>;
  promote(from: Channel, to: Channel): Promise<void>;
}
```

Two implementations:

- `workerPinStore(env: { BUNDLES_KV: KVNamespace })` — wraps
  `@week0/kv/worker.ts:BundlesKv` for Worker-side code.
- `restPinStore(opts: { apiToken, accountId, namespaceId })` — wraps
  `@week0/kv/rest.ts` for Node / CI.

### 5.3 PackageManager — the high-level API

```ts
interface PackageManager {
  fetch(
    kind: BundleKind,
    file: string,
    opts?: { sha?: string },
  ): Promise<ReadableStream>;
  publish(kind: BundleKind): Promise<{ sha: string }>; // build + put + setPin
  build(kind: BundleKind): Promise<BuildResult>;
  push(kind: BundleKind, result: BuildResult): Promise<{ sha: string }>;
  pull(
    kind: BundleKind,
    opts?: { sha?: string; destination?: string },
  ): Promise<void>;
  stageLocal(
    kind: BundleKind,
    opts?: { sha?: string; all?: boolean },
  ): Promise<void>;
  pin(kind: BundleKind, sha: string, channel?: Channel): Promise<void>;
  promote(from: Channel, to: Channel): Promise<void>;
}
```

`publish` is `build + push + pin preview`; splitting it lets CI run `build` →
`push` → `pin` separately for retries without rebuilding.

### 5.4 CLI command surface

```
week0 --help
week0 <cmd> --help

week0 dev                                   # spawn vite dev server
week0 codegen                               # regen lesson-IDs + friends
week0 recordings upload                     # (was: scripts/upload-local-recordings.ts)

week0 bundle build <kind>
week0 bundle push <kind> [--channel preview|prod]
week0 bundle pull <kind> [--sha <sha>] [--destination <path>]
week0 bundle stage <kind> [--all] [--sha <sha>]
week0 bundle pin <kind> <sha> [--channel preview|prod]
week0 bundle publish <kind>                  # build + push + pin preview
week0 bundle promote [--from preview] [--to prod]
```

Backward-compat shims during rollout (removed one release later):

- `week0 bundle-local` → `week0 bundle stage --all`
- `week0 upload-local-recordings` → `week0 recordings upload`

Each command is a folder: `scripts/src/commands/<name>/command.ts` exports a
`register(cli: CAC)` function; `bin.ts` imports and invokes each. Helpers split
into sibling files when the body warrants.

## 6. Lifecycle flows

### 6.1 Local dev — first run

1. `just dev` → `pnpm exec week0 dev` → `pnpm --filter week0-web dev`.
2. On port 5173 bind failure: stop and report. Do not auto-pick another port
   (Playwright, Paraglide, and the `start-client-core` patch all hardcode 5173).
3. SSR root loader calls `fetchBundleManifest()` which hits
   `/api/bundles/manifest`, which hits the pin store, which hits KV.
4. Client receives SSR-injected manifest in `sessionStorage`.
5. First bundle fetch: `getBundleFile(kind, sha, file)` → IDB miss → fetch
   `/api/bundles/<kind>/<sha>/<file>` → Worker route → local transport pulls
   from miniflare R2 → writes to IDB → returns.

### 6.2 Local dev — bundle seeding

1. `just bundle-local` → `pnpm exec week0 bundle stage --all`.
2. For each kind, preference order: a. Local build output (if freshly built). b.
   Preview-channel HTTP download (cached under `web/.cache/bundles/`). c. Legacy
   cache files. d. Error with actionable message.
3. Each resolved artifact pushed into miniflare via `wranglerTransport.put`.
4. Pins written to miniflare KV via the local pin store.
5. Staged manifest written to `web/.cache/bundles/staged-manifest.json`.

### 6.3 CI publish

1. `.github/workflows/bundles.yml` matrix fans out one shard per kind.
2. Shard runs `pnpm exec week0 bundle publish <kind>`.
3. Library calls `build(kind)` → `push(kind, result)` →
   `pin(kind, sha, "preview")`.
4. Transport: `awsClientTransport` with secrets from CI env.
5. Pin store: `restPinStore` with `CLOUDFLARE_API_TOKEN`.

### 6.4 Promotion

1. Operator runs `week0 bundle promote` (defaults preview → prod).
2. `promoteAll` in `BundlesKv` — atomic snapshot-and-copy.
3. Clients reading `manifest` on next SSR pick up the new prod shas;
   content-addressed URLs invalidate naturally.

### 6.5 Adding a new bundle kind

Adding `foo`:

1. `@week0/kv/src/keys.ts` — add `"foo"` to the `BundleKind` union.
2. `packages/bundles/src/registry.ts` — add the `foo` spec: `r2Prefix`,
   `localStagePath`, `inlinedManifest`, `remoteArtifacts`, `whitelist`, `build`.
3. `packages/bundles/src/commands/build-foo.ts` — the build body.
4. `.github/workflows/bundles.yml` — add `foo` to the shard matrix.

Nothing else. The Worker route, dev-panel, client cache, pin schema, CLI
surface, and local staging all pick up the new kind for free because they read
from the registry.

## 7. Operational requirements

### 7.1 Logging

- Every command top-lines a scoped child logger:
  `const log = logger.child({ scope: "cli:bundle:build" })`.
- Library modules do the same with their own scope (`"bundles:transport:aws"`,
  `"bundles:registry"`).
- No stray `console.log` in server code (CLAUDE.md "Logging" rule).
- Browser-side `console.*` acceptable for one-off dev ergonomics but the logger
  is preferred.
- Prod browser clients stubbed at `warn`. Dev stays at `debug`.

### 7.2 Error semantics

- Every CLI `.action()` body runs inside a `withRun()` wrapper that: catches,
  logs with the error object and command context, prints a user-facing hint, and
  calls `process.exit(1)`.
- Library functions throw typed errors (`BundleNotFoundError`, `TransportError`,
  `PinConflictError`) with enough context that the wrapper's log is actionable
  without a stack-trace dive.
- Non-zero exit must propagate through `just` and CI; don't swallow.

### 7.3 Observability

- `week0 --version` reads from `scripts/package.json`.
- `week0 bundle manifest [--channel X]` (nice-to-have, not requirements-level)
  prints the current channel manifest for quick diagnostics.
- CI logs each phase of `publish` separately so a `push` failure vs. a `build`
  failure is immediately distinguishable.

### 7.4 Security / credentials

- CLI never embeds R2 credentials; reads from `web/.dev.vars` or env
  (`R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `CF_ACCOUNT_ID`).
- `week0 bundle push` / `pin` / `promote` require creds;
  `week0 bundle stage --all` with only local-channel fallbacks must work on a
  fresh clone with **no creds** (reads via public preview HTTP).
- `restPinStore` requires `CLOUDFLARE_API_TOKEN`; absence is a loud error, not a
  silent fallback.

### 7.5 Toolchain discovery

The library's build functions depend on external toolchains. Fail fast with
clear errors when missing:

- Java 25: `WPILIB_JDK_HOME`, `TEAVM_JDK_HOME`, or
  `/usr/lib/jvm/java-25-openjdk`. Teavm-javac ships its own JDK 25 langtools
  internally; the host needs a Gradle-parseable JVM (JDK 21 fallback OK for
  launcher).
- `cargo` with `wasm32-wasip2` target for ristretto.
- `uv` for models (FreeCAD Python).
- `wrangler` for the local transport.
- ImageMagick for og / asset work (not bundle-related but may be discovered at
  CLI startup).

## 8. Non-functional requirements

### 8.1 No build step

Library and CLI stay source-only. `noEmit: true` in every `tsconfig.json`.
`exports` point at `.ts`. CLI runs via tsx shebang. No `dist/`, no
`.tsbuildinfo`, no rollup / tsup.

### 8.2 Workspace membership

`scripts/` joins `pnpm-workspace.yaml` as its own entry (not under
`packages/*`). `packages/bundles/` lives under the existing `packages/*` glob
after the rename from `packages/bundling/`.

### 8.3 Dependency boundaries

- `@week0/bundles` may depend on: `@week0/kv`, `@week0/offline`,
  `@week0/logging`, `@week0/utils`. Must not depend on `@week0/scripts`.
- `@week0/scripts` may depend on: `@week0/bundles`, `@week0/kv` (only for
  types), `@week0/logging`, `@week0/utils`, `cac`. Must not re-implement R2 / KV
  / build logic.
- Neither package depends on `web/`.
- Client re-export: `@week0/bundles/client` re-exports from
  `@week0/offline/bundles`; `@week0/offline` does not depend on
  `@week0/bundles`.

### 8.4 CI parity

Every current `publish-<kind>` invocation in `.github/workflows/bundles.yml` has
a one-to-one replacement. No silent behavior change. The workflow file is edited
in the same PR that retires the old CLI entry point.

### 8.5 Muscle memory

`just codegen`, `just dev`, `just bundle-local`, `just upload-local-recordings`
continue to work as thin wrappers invoking `week0`. The justfile shrinks; it
does not disappear. Comment header updated to point at `week0 --help`.

### 8.6 Backward compat during rollout

For one release window, both old and new entry points work:

- Old `packages/bundling/bin/cli.ts` remains functional and deprecation-warns on
  invocation.
- `week0 bundle-local` and `week0 upload-local-recordings` top-level aliases
  exist alongside the verb-nested forms.

Removed in the release after once all internal callers migrate.

## 9. Open questions (resolve during implementation)

- **Progress reporting** for long `push` / `pull` operations — pino log lines,
  or a proper progress bar in the CLI? Decision deferred; start with log lines,
  upgrade if the UX bites.
- **Concurrency** inside `publish` for multi-file kinds (ristretto's four cores,
  teavm's wasm + classlibs) — serial today in the CLI, library should probably
  parallelize with a small concurrency cap. Benchmark before deciding on a
  number.
- **Worker-side `BundleProvider` migration path** — the current `BundleProvider`
  composes fetch + preopen tree building; it should move into `@week0/bundles`
  cleanly, but the exact shape of its constructor (what it needs from the Worker
  env) needs a close read before being retyped.
- **Dev-panel API surface** — the dev-panel currently reads directly from
  `BundlesKv` and the R2 binding. It should go through the library's `PinStore`
  and `Transport`. Whether the dev-panel component itself moves into
  `@week0/bundles/dev-panel` or stays in `web/` with an import is a separate
  decision.

## 10. Reuse checklist

Pieces that **must be reused**, not re-implemented:

- `@week0/kv/keys.BundleKind`, `BUNDLE_KINDS`.
- `@week0/kv/worker.BundlesKv` — `getSha`, `getManifest`, `getManifestOrNull`,
  `setSha`, `promoteAll`.
- `@week0/kv/rest` — REST client for CI promote.
- `packages/bundling/src/r2.ts` — `putIfMissing`, `fetchObject`, `listObjects`
  (wrapped as `awsClientTransport`).
- `packages/bundling/src/key.ts` + `catalog.ts` — key builders.
- `packages/bundling/src/bundle-provider.ts` — server/worker fetch + preopen
  tree.
- `@week0/offline/bundles` — client IDB cache (`getBundle`, `getBundleFile`,
  `bundleUrl`), in-flight dedup.
- `web/src/routes/api/bundles/manifest.ts`, `.../$kind/$sha/$file.ts` — Worker
  routes become library callers, implementation unchanged.
- `web/src/server/r2.ts:presignPublicDownload` — presigning cache unchanged.
- `isLocal(env)` from `@week0/utils/environment` — transport branch.
- The six `build-<kind>` function bodies in `packages/bundling/src/commands/` —
  moved into registry.build entries, logic preserved.

Pieces that **may be replaced** if cleaner:

- `scripts/bundle-local.ts` orchestration logic — reshaped into the library's
  `stageLocal({ all: true })` path.
- `packages/bundling/bin/cli.ts` command wiring — wholly replaced by the
  `week0 bundle` CLI surface.

## 11. Acceptance tests

An implementation satisfies this document iff all of the following are true
after the final rollout release:

### 11.1 Grep gates

- `grep -rn "pnpm tsx scripts/" .` → zero hits.
- `grep -rn "packages/bundling/bin/cli.ts" .` → zero hits (after the deprecation
  window closes).
- `grep -rn "@week0/bundling" .` → zero hits (after rename).
- `grep -rn "AwsClient\b" scripts/` → zero hits (CLI uses no direct R2 client).
- `grep -rn "BundlesKv\b" scripts/` → zero hits (CLI uses no direct KV).

### 11.2 Discoverability

- `pnpm exec week0 --help` lists every migrated command with descriptions.
- `pnpm exec week0 bundle --help` lists all six bundle verbs.
- `pnpm exec week0 bundle build --help` documents `<kind>` positional and
  `--help`.

### 11.3 Parity

- For each of the six bundle kinds, `week0 bundle build <kind>` and the
  pre-migration `publish-<kind>` produce identical artifact shas on a clean
  tree.
- `pnpm tsx scripts/codegen.ts` vs. `week0 codegen` → identical `git status`
  after each.
- `just codegen`, `just dev`, `just bundle-local`,
  `just upload-local-recordings` all succeed end-to-end.

### 11.4 Behavior

- Dev server boots on 5173.
- A lesson that exercises teavm (fetches `compiler.wasm.gz`) and ristretto
  (fetches `.core.wasm` chunks) compiles and runs end-to-end.
- One shard of `.github/workflows/bundles.yml` rewired to the new CLI succeeds
  against the preview environment.
- `week0 bundle promote preview prod` succeeds against a non-prod target
  (dry-run acceptable for the gate).

### 11.5 Hygiene

- No `dist/` or `.tsbuildinfo` anywhere under `packages/bundles/` or `scripts/`.
- No `console.log` added; every new log goes through
  `logger.child({ scope: "..." })`.
- `pnpm --filter @week0/bundles typecheck` clean.
- `pnpm --filter @week0/scripts typecheck` clean.
- `pnpm --filter week0-web typecheck` clean.
- `pnpm --filter week0-web build` succeeds (catches dangling imports `tsc`
  misses).

## 12. Glossary

- **Bundle** — a kind × sha × file set. Examples: the `compiler.wasm.gz` for a
  specific teavm build; the four `.core.wasm` files for a specific ristretto
  build.
- **Kind** — one of six static values enumerated in `@week0/kv/keys.BundleKind`.
- **Pin** — the per-channel assertion in KV that a specific kind currently
  resolves to a specific sha.
- **Channel** — `"preview"` or `"prod"`. Namespace stays the same; channels
  differentiate via KV key segment.
- **Inlined manifest** — the small compile-time artifacts (JS shim, `.d.ts`)
  bundled into the TypeScript output.
- **Remote artifact** — the large runtime artifact stored in R2 at
  `<prefix>/<sha>/<file>`.
- **Transport** — the abstraction over put/get/head/list for a given backend
  (local wrangler, remote AwsClient, Worker binding).
- **Stage** — populate a local filesystem location (the package's `dist/` for
  inlined files, miniflare R2 for remote files) so that `pnpm dev` works
  end-to-end.
- **Promote** — copy all pins for all kinds from one channel to another
  atomically.
