# Replace committed pins with a KV-backed channel manifest

## Context

The in-flight implementation (previous version of this plan, already executed)
added a committed `RUNTIME_PIN` constant plus `compute-ristretto-pin --write` /
`verify-ristretto-pin` to force the author to bump a content hash alongside
every Rust edit. That discipline doesn't fit the repo: five bundle deps,
agent-driven workflows where "forgot to bump" is expected, not caught in review.
The other four bundles (teavm, jdk, wpilib, practice-field) also carry
hand-maintained version-suffix pins in `packages/bundling/src/pins.ts`, with the
same "individual pin management" shape the user rejected.

The replacement is to delete all committed pins and let the Worker resolve
"current version per bundle" at request time from Cloudflare KV. KV stores one
key per `(channel, kind)` pair; R2 remains content-addressed and immutable; the
publish pipeline writes a kind's new sha to the `preview` channel on upload; a
separate promotion step copies `preview` → `prod`. Dev edit → `just build` →
push: `bundles.yml` handles everything else.

## End state

**No repo state about "which version is current."** `pins.ts` goes away.
`RUNTIME_PIN`, `TEAVM_PIN`, `JDK_PIN`, `WPILIB_PIN`, `PRACTICE_FIELD_PIN` all
deleted. `JDK_VERSION`, `WPILIB_VERSION` stay as upstream-tracking constants
used by the build commands themselves (they feed `source` URLs for Gradle), but
they no longer serve as pins.

**R2 keys become content-addressed.** From today's `<kind>/<pin>/<file>` (e.g.
`teavm/teavm-b89345a-gz1/compiler.wasm.gz`) to `<kind>/<sha>/<file>` where
`<sha>` is the short sha256 (12 hex) of the artifact (ristretto: of the
sorted-concat dist/; others: of the bundle `.tar.gz` or each uploaded artifact).

**KV is the only mutable state.** Two prefixes under the existing `week0_kv`
binding:

- `bundles:channels:preview:<kind>` → sha string
- `bundles:channels:prod:<kind>` → sha string

Every KV read goes through a typed wrapper (`BundlesKv`) exported from
`@week0/kv/worker` alongside `OgMetaKv` (see "New workspace package" section
below). OG's `og:lastAccess:` prefix and the new `bundles:` prefix never
collide; the `kvFor(kv)` factory exposes both.

**URLs are content-addressed; KV reads are server-only.**

The browser never sees a sha-less bundle URL. Everything the client fetches is
`/api/bundles/<kind>/<sha>/<file>` — the sha comes from sessionStorage (which
was populated by SSR injection, which read KV server-side). Content-addressed
URLs are immutable, so the route sets
`Cache-Control: public, max-age=31536000, immutable` on every response. Browser
cache + Cloudflare edge cache do their job; no re-fetch across sessions as long
as the sha is unchanged. When a sha bumps, the sessionStorage manifest has a new
sha → client constructs a different URL → old URL never re-requested → cache
naturally invalidates.

KV is read in exactly four places, all server-side:

1. The SSR loader (injects the manifest into initial HTML).
2. `/api/bundles/manifest` endpoint (for cold worker boot; short
   `Cache-Control: max-age=60`).
3. `/admin/bundles` loader (reads both channels).
4. The `promote-prod` CLI command (via `@week0/kv/rest`).

None of these runs on the request path for a bundle's bytes. That request path
is literally "validate sha regex → key is `<kind>/<sha>/<file>` → in-prod
presign + 302, in-local `env.R2.get()`". No KV call.

**SSR injects the resolved manifest.** The page's SSR response embeds
`<script>sessionStorage.setItem('week0_bundles', '…')</script>` before any
client JS loads. `web/src/lib/providers.ts` reads from sessionStorage and uses
the per-kind shas inline:
`fetch(\`/api/bundles/teavm/${m.teavm}/compiler.wasm.gz\`)`. No `teavmBase`/`runtimeBase`module-level base aliases — they're redundant one-liners once the sha varies per fetch. Workers (which don't have sessionStorage) fetch`/api/bundles/manifest`
on boot.

**Dev page at `/admin/bundles`.** Table per kind: current preview sha, current
prod sha, full R2 object history with sizes + upload times. Admin-gated via the
same pattern as `/admin/stats`.

## File-by-file changes

### New workspace package: `@week0/kv`

Pulls today's scattered KV logic (web-only `web/src/lib/kv/og-meta.ts` and the
factory in `web/src/lib/kv/index.ts`) plus the new bundle-channel logic into a
dedicated workspace package. Also hosts the Node-side REST client so the
bundling CLI can write to KV from CI without a Worker.

**Shape:**

```
packages/kv/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts    # re-exports both ./keys and ./worker (for ergonomic web/ imports)
│   ├── keys.ts     # pure types + key-format strings, no I/O
│   ├── worker.ts   # KVNamespace-based clients (BundlesKv, OgMetaKv) + kvFor()
│   └── rest.ts     # Cloudflare KV REST client for Node-side writes
```

**`package.json`:**

- `"name": "@week0/kv"`
- `"private": true`
- Exports map:
  - `"./keys"` → `"./src/keys.ts"`
  - `"./worker"` → `"./src/worker.ts"`
  - `"./rest"` → `"./src/rest.ts"`
- `peerDependencies` on `@cloudflare/workers-types` (the Worker wrappers
  reference `KVNamespace`; the Node rest client doesn't).
- No deps otherwise; keys.ts is pure.

**Workspace wiring:**

- `pnpm-workspace.yaml` already includes `packages/*`, so the new package is
  picked up automatically.
- Add `"@week0/kv": "workspace:*"` to `web/package.json` and
  `packages/bundling/package.json`.

**`keys.ts`** (pure strings + types, no I/O — importable from either Worker or
Node without pulling the REST or KVNamespace types):

```ts
export const CHANNELS = ["preview", "prod"] as const;
export type Channel = (typeof CHANNELS)[number];

export type BundleKind =
  "teavm" | "ristretto" | "jdk" | "wpilib" | "practice-field";
export const BUNDLE_KINDS: readonly BundleKind[] = [
  "teavm",
  "ristretto",
  "jdk",
  "wpilib",
  "practice-field",
];

// Every bundle carries a humanName + humanDescription so the admin
// page, logs, and any future error surface can render something a
// non-maintainer understands. `humanName` is the short label shown in
// tables / headings; `humanDescription` is a one-sentence "what is
// this and why do we ship it" that explains the bundle's role to a
// human skimming /admin/bundles for the first time.
export type BundleMetadata = {
  humanName: string;
  humanDescription: string;
};

export const BUNDLE_METADATA: Record<BundleKind, BundleMetadata> = {
  teavm: {
    humanName: "TeaVM",
    humanDescription:
      "Java-to-wasm compiler (compiler.wasm + classlib bins) that turns lesson Java source into wasm the browser can run.",
  },
  ristretto: {
    humanName: "Ristretto runtime",
    humanDescription:
      "The JVM bytecode interpreter compiled to wasm — executes the Java classes produced by TeaVM inside the browser.",
  },
  jdk: {
    humanName: "JDK runtime image",
    humanDescription:
      "Trimmed Corretto runtime (java.base + jdk.zipfs) mounted into ristretto's WASI preopens as the bootstrap classpath.",
  },
  wpilib: {
    humanName: "WPILib",
    humanDescription:
      "FIRST Robotics control-system jars (wpilibj, wpimath, wpiutil, hal) that robot-focused lessons depend on.",
  },
  "practice-field": {
    humanName: "Practice field",
    humanDescription:
      "First-party Java façade whose native methods are implemented as ristretto intrinsics — the lesson's robot sandbox.",
  },
};

export function bundleChannelKey(channel: Channel, kind: BundleKind): string {
  return `bundles:channels:${channel}:${kind}`;
}

// Prefix for OG image last-access timestamps. Moved from
// web/src/lib/kv/og-meta.ts to keep every KV prefix in one place —
// easier to audit for collisions.
export const OG_LAST_ACCESS_PREFIX = "og:lastAccess:";
```

Adding a new bundle is therefore a two-line change in this file (extend
`BundleKind` + `BUNDLE_KINDS` + `BUNDLE_METADATA`) plus the build/upload
command. TypeScript's `Record<BundleKind, …>` makes the metadata requirement
exhaustive — forget an entry and the compiler catches it before CI does.

**`worker.ts`** (consumes `KVNamespace`; imported by the Worker):

```ts
import {
  BUNDLE_KINDS, bundleChannelKey, OG_LAST_ACCESS_PREFIX,
  type Channel, type BundleKind,
} from "./keys";

export class BundlesKv {
  constructor(private readonly kv: KVNamespace) {}
  async getSha(channel: Channel, kind: BundleKind): Promise<string | null> { … }
  async getManifest(channel: Channel): Promise<Record<BundleKind, string>> { … }
  async setSha(channel: Channel, kind: BundleKind, sha: string): Promise<void> { … }
  async promoteAll(from: Channel, to: Channel): Promise<void> { … }
}

export class OgMetaKv {
  // Verbatim move from web/src/lib/kv/og-meta.ts, references
  // OG_LAST_ACCESS_PREFIX from ./keys instead of a local const.
  …
}

export function kvFor(kv: KVNamespace): {
  readonly bundles: BundlesKv;
  readonly ogMeta: OgMetaKv;
} {
  return { bundles: new BundlesKv(kv), ogMeta: new OgMetaKv(kv) };
}
```

Note that `kvFor` takes a raw `KVNamespace` now, not the env object — the
package has no business knowing the binding name (`env.week0_kv`). Call sites
change from `kvFor(env)` to `kvFor(env.week0_kv)`; trivial.

**`rest.ts`** (Node-side, imported by `packages/bundling`):

```ts
export type KvRestClient = {
  put(key: string, value: string): Promise<void>;
  get(key: string): Promise<string | null>;
  list(prefix?: string): Promise<string[]>;
  delete(key: string): Promise<void>;
};

export function kvRestFromEnv(): KvRestClient { … }
// Reads CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID + KV_NAMESPACE_ID
// from env or web/.dev.vars via the same loader R2 uses.
```

**Context passing (addressing your feasibility concern):**

- Worker: `import { kvFor } from "@week0/kv/worker"` →
  `kvFor(getEnv().week0_kv).bundles.getManifest("preview")`. Same shape as
  today's OgMetaKv call sites.
- Node CLI: `import { kvRestFromEnv } from "@week0/kv/rest"` +
  `import { bundleChannelKey } from "@week0/kv/keys"`. Each publish command does
  `await kv.put(bundleChannelKey("preview", kind), sha)` after a successful
  upload.
- Both sides import `bundleChannelKey` from the same `./keys` module so the
  prefix convention never forks.

### Removing the web-local KV

- Delete `web/src/lib/kv/og-meta.ts` + `web/src/lib/kv/index.ts`.
- Update every `import { kvFor } from "~/lib/kv"` /
  `import { OgMetaKv } from "~/lib/kv/og-meta"` call site to
  `import { kvFor } from "@week0/kv/worker"`. Grep says it's `packages/og/*`,
  `web/src/server/og.ts`, and the OG-related routes — none of which this change
  otherwise touches.

### R2 layout + upload commands

**Content addressing.** Every upload command computes the sha BEFORE upload
(already does for `x-amz-meta-sha256`), uses that as the key segment:

- `upload-teavm`: key `teavm/<sha>/compiler.wasm.gz` etc. (previously
  `teavm/<TEAVM_PIN>/compiler.wasm.gz`). Still four files per upload; use the
  sha of `compiler.wasm.gz` (the biggest + most representative) as the shared
  segment.
- `upload-ristretto`: key `ristretto/<sha>/<file>`. Sha is the short-sha256 of
  sorted-concat of `dist/` (same logic as the current `computePinFromDist`).
- `upload-runtime`: key `<kind>/<sha>/bundle.tar.gz` where `<sha>` is the sha of
  `bundle.tar.gz`. One kind per invocation now (the filter arg stays).
- `upload-compile-classlib`: still one file, keyed under JDK's sha (whichever
  sha `upload-jdk` just wrote) — pass the sha into this command from the
  publish-jdk composite.

**Every upload command, after a successful PUT:** call
`putKvValue(channelKey("preview", "<kind>"), sha)`. Idempotent re-runs either
SKIP (R2 key exists) and still write-through the same KV value, or PUT (new
content) and write the new sha.

### Removed from `packages/bundling/`

- `src/pins.ts` — deleted. `JDK_VERSION` + `WPILIB_VERSION` move to
  `src/catalog.ts` (they're really source-URL config, not pins). All `*_PIN`
  constants gone.
- `src/commands/compute-ristretto-pin.ts` — deleted.
- `src/commands/verify-ristretto-pin.ts` — deleted.
- `publish-ristretto` no longer calls `verify-ristretto-pin`.
- Everywhere that previously called `teavmKey(file)` / `runtimeKey(file)` /
  `runtimeBundleKey(kind, pin, file)` — refactored to take an explicit `sha`
  argument.

### Web route layer

**Delete:** `web/src/routes/api/bundles/runtime/$pin/$file.ts`,
`web/src/routes/api/bundles/teavm/$pin/$file.ts`, and the per-kind catch-all
under `web/src/routes/api/bundles/$kind/$pin.ts`.

**New sha-full route:** `web/src/routes/api/bundles/$kind/$sha/$file.ts` (for
teavm/ristretto multi-file and runtime-bundle single-file layouts —
JDK/WPILib/practice-field all serve `bundle.tar.gz` under the same path shape).

Steps:

1. Validate `$kind` against `BUNDLE_KINDS`, `$sha` against a tight regex
   (`/^[a-f0-9]{8,32}$/`), `$file` against the per-kind whitelist from
   `ARTIFACT_KINDS` content-type config.
2. Build the R2 key `<kind>/<sha>/<file>`.
3. In local dev (`isLocal(env)`) → `env.R2.get(key)` stream response.
4. In preview/prod → `presignPublicDownload(kind, relKey)` → 302.
5. Set `Cache-Control: public, max-age=31536000, immutable` on both the 302 and
   the local stream response. The sha in the URL is the content hash; by
   construction the response bytes are immutable.

**No KV read on this path.** Resolution happens before the client ever
constructs this URL (via SSR injection or the manifest endpoint below).

**New manifest endpoint:** `web/src/routes/api/bundles/manifest.ts` returns the
full `{ teavm, ristretto, jdk, wpilib, "practice-field" }` sha map for the
current channel as JSON. Used by the worker-boot path and by the admin page.
Reads KV via `kvFor(env).bundles.getManifest`. Response headers:
`Cache-Control: public, max-age=60` — short enough that promote-prod propagates
within a minute, long enough that cold worker boots in the same minute share the
read.

### R2 ARTIFACT_KINDS cleanup

`web/src/server/r2.ts`:

- Rename `teavm-artifact` → `teavm` (`contentTypes` unchanged).
- Rename `runtime-cores` → `ristretto` (remove the entry added under the earlier
  plan; readd under the new name, same config minus pin references).
- Rename `runtime-bundle` → `bundles` (one kind per upload — jdk, wpilib,
  practice-field all share this ArtifactKind config).

The `presignPublicDownload` callers take the renamed kinds.

### SSR injection + sessionStorage

**Where SSR happens:** `web/src/ssr.tsx` (the custom entry we must not touch,
per project CLAUDE.md). Hook in without replacing: expose the manifest via a
route loader or a Solid Start server function.

**Approach:** `web/src/routes/__root.tsx` adds a server-only loader that calls
`kvFor(getEnv()).bundles.getManifest(channel)` and injects the result via a
`<script>` tag in the `<head>` of the SSR response. The inline script writes to
sessionStorage before any other client module runs:

```html
<script>
  (function () {
    try {
      sessionStorage.setItem("week0_bundles", '{"teavm":"abc",…}');
    } catch (e) {}
  })();
</script>
```

JSON embedded is XSS-safe (pure JSON.stringify of a `Record<string, string>` of
short hex strings — no untrusted content).

**Providers move into `@week0/bundling`.** The provider object is pure "bundle
structure → fetch URLs → wasm/bytes" plumbing — exactly what bundling owns.
Today's `web/src/lib/providers.ts` leaks filename knowledge
("compile-classlib-teavm.bin.gz", individual core names) into web, which has
nothing to do with bundle structure. Moving fixes that AND lets the standalone
profiler app reuse the same factory.

**New module:** `packages/bundling/src/browser/providers.ts` — a browser-only
submodule (bundling's package.json gains a `./browser/providers` export; the
Node CLI never imports it).

Signature:

```ts
import type { Preopen, Providers } from "@week0/execution";
import type { BundleKind } from "@week0/kv/keys";
import { RUNTIME_WASM_CORES } from "../catalog";

export type BrowserProviderInputs = {
  /** Resolved sha per bundle for the current channel. Caller reads
   *  from SSR-injected sessionStorage (web/) or a /api/bundles/manifest
   *  fetch (worker boot path). */
  manifest: Record<BundleKind, string>;
  /** Called for the JDK + any libraries. The caller owns caching
   *  strategy — web/ uses IndexedDB via `ensureBundle`; the profiler
   *  app uses an in-memory stash. */
  bundleCache: (
    kind: BundleKind,
    opts: { onProgress?: (received: number, total: number | null) => void },
  ) => Promise<Preopen>;
  libraries?: readonly BundleKind[];
  onDepsProgress?: (received: number, total: number | null) => void;
};

export function createBrowserProviders(
  inputs: BrowserProviderInputs,
): Providers {
  const m = inputs.manifest;
  const teavmBase = `/api/bundles/teavm/${m.teavm}`;
  const ristrettoBase = `/api/bundles/ristretto/${m.ristretto}`;
  return {
    teavmWasm: async () => {
      const res = await fetch(`${teavmBase}/compiler.wasm.gz`);
      if (!res.ok || !res.body) throw new Error(`teavm wasm: ${res.status}`);
      return new Response(
        res.body.pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer();
    },
    teavmSdk: () =>
      fetch(`${teavmBase}/compile-classlib-teavm.bin.gz`).then((r) =>
        r.arrayBuffer(),
      ),
    ristrettoCoreNames: RUNTIME_WASM_CORES,
    ristrettoCore: async (name) =>
      WebAssembly.compileStreaming(fetch(`${ristrettoBase}/${name}`)),
    jdkPreopen: () =>
      inputs.bundleCache("jdk", { onProgress: inputs.onDepsProgress }),
    libraryPreopens: inputs.libraries?.length
      ? async () =>
          Promise.all(
            inputs.libraries!.map((k) =>
              inputs.bundleCache(k, { onProgress: inputs.onDepsProgress }),
            ),
          )
      : undefined,
  };
}
```

**`web/src/lib/providers.ts` becomes a thin adapter:**

```ts
import { createBrowserProviders } from "@week0/bundling/browser/providers";
import { ensureBundle } from "~/lib/bundles";
import type { BundleKind } from "@week0/kv/keys";

function readManifest(): Record<BundleKind, string> {
  const raw = globalThis.sessionStorage?.getItem("week0_bundles");
  if (!raw) throw new Error("week0_bundles missing from sessionStorage");
  return JSON.parse(raw);
}

export function createWebProviders(options: {
  libraries?: readonly BundleKind[];
  onDepsProgress?: (r: number, t: number | null) => void;
}) {
  return createBrowserProviders({
    manifest: readManifest(),
    bundleCache: (kind, opts) => ensureBundle(kind, opts),
    libraries: options.libraries,
    onDepsProgress: options.onDepsProgress,
  });
}
```

The sessionStorage read is a one-liner that the web adapter owns. The ~90 lines
of fetch/decompress/compile plumbing move out of web entirely.

**Caching:** Browser caches by request URL; sha-full URLs under
`Cache-Control: immutable` mean the second page load pays zero bytes.

**Worker contexts don't have sessionStorage.** Outer-worker's `makeProviders`
callback fetches `/api/bundles/manifest` for the sha map, then calls the same
`createBrowserProviders` with that manifest

- a worker-side `bundleCache` (which may just call `ensureBundle` piped back to
  main thread, or a worker-local cache). See the next section.

### Web Worker (outer.ts) boot

`packages/execution/src/worker/outer.ts:70` calls `options.makeProviders(post)`.
That callback is defined on the main thread but called inside the worker (via
how `startExecutionWorker` is spawned). The worker context can't read
sessionStorage.

**Change:** `makeProviders` takes the manifest as a param — it's passed through
the worker's init message. `web/` plumbs it:

1. Main thread spawns the outer worker.
2. Main thread reads sessionStorage, sends `{ type: "manifest", data }` as the
   first message.
3. Worker's `startExecutionWorker` awaits that message before calling
   `makeProviders(post, manifest)`.
4. Providers close over the manifest.

Alternatively (simpler): the worker just `fetch('/api/bundles/manifest')` on
boot. One extra round trip per worker spawn (~10 ms same-origin), no message
plumbing. Default to this; switch to message-passing if it shows up in the
trace.

### Local dev

`seed-local.ts` extends to also seed KV channels. Each kind's upload step
computes the local build's sha and calls
`wrangler kv key put --local bundles:channels:preview:<kind> <sha>`. Preview is
the only channel locally; a Worker running `BUNDLE_CHANNEL=prod` locally would
fail the `getManifest` call with a clear error.

Also, every `stage-*` command (`stage-teavm`, `stage-ristretto`,
`stage-classlib`) writes `web/.cache/bundles/staged-manifest.json` after a
successful pull: `{ teavm: "<sha>", ristretto: "<sha>", … }`. Node-side test
fixtures that currently import `JDK_PIN` / `WPILIB_PIN` / `PRACTICE_FIELD_PIN`
(`packages/execution/node/fixtures/providers.ts`,
`packages/execution/node/tests/wpilib/wpilib-pipeline.test.ts`,
`web/src/offline/lesson-deps.ts`, `web/src/lib/bundles/manifest.ts`) switch to
reading this file. The Node fixture path doesn't have a KV binding and we don't
want tests to require a live Cloudflare account, so a disk-committed stage
manifest is the right shape — `seed-local` or `stage-*` writes it; tests read
it; `.gitignore` already covers `web/.cache/`.

### Admin dev page

**`web/src/routes/admin/bundles.tsx`** — new. Server loader:

```ts
const kv = kvFor(getEnv()).bundles;
const preview = await kv.getManifest("preview");
const prod = await kv.getManifest("prod");
const history = await Promise.all(
  BUNDLE_KINDS.map(async (kind) => {
    const objects = await listObjectsInBucket(kind);
    return { kind, objects };
  }),
);
return { preview, prod, history };
```

UI: card per kind, each titled by `BUNDLE_METADATA[kind].humanName` (not the
lowercase slug) with the `humanDescription` rendered underneath. Below the
header: preview sha + prod sha side by side, then a table of all R2 objects
under that kind's prefix (sha, size, upload time, inferred-from-key). Promote
button per kind that fires a server function copying preview → prod for that
kind. "Promote all" button at the top.

The metadata fields also drive any other place a bundle is surfaced to a human —
CLI publish-output banners, error messages ("couldn't resolve the JDK runtime
image sha for channel=prod"), future in-product progress indicators. Agents and
lesson authors should never see raw slugs like `"practice-field"` in user-facing
text.

`listObjectsInBucket` factors the existing `listObjects` helper (used in
`packages/bundling/src/r2.ts`) into a web-safe variant using the Workers R2
binding's `.list({ prefix })`.

### Release/promotion

**`just promote-prod`** — new recipe. Calls
`pnpm tsx packages/bundling/bin/cli.ts promote-prod`. The CLI reads all five
preview shas via `kv-rest`, writes them to each `bundles:channels:prod:<kind>`
key. Human-driven for now; a release workflow can add it when we need
gh-tag-triggered automation.

### Workflow changes

**`.github/workflows/bundles.yml`:**

- Matrix shards publish to R2 under the new content-addressed keys AND
  write-through to `bundles:channels:preview:<kind>` via `kv-rest`.
- `integration-tests` job unchanged in shape — but `stage-teavm` and
  `stage-ristretto` take a sha arg (resolved from preview channel at stage time,
  fetched via the new `getKvValue` helper).

**`.github/workflows/ci.yml`:**

- `playwright` + `deploy` jobs stage by reading the preview channel.
  `stage-teavm` and `stage-ristretto` take the sha argument; no committed pin to
  look at.
- deploy deploys with `BUNDLE_CHANNEL=preview` for main branch,
  `BUNDLE_CHANNEL=prod` for release tags.

### wrangler.jsonc

Add `vars.BUNDLE_CHANNEL`:

- Top-level (local dev): `"preview"`
- `env.preview.vars.BUNDLE_CHANNEL`: `"preview"`
- `env.production.vars.BUNDLE_CHANNEL`: `"prod"`

### Removed files summary

- `packages/bundling/src/pins.ts`
- `packages/bundling/src/commands/compute-ristretto-pin.ts`
- `packages/bundling/src/commands/verify-ristretto-pin.ts`
- `web/src/lib/kv/og-meta.ts` (moved into `@week0/kv/worker`)
- `web/src/lib/kv/index.ts` (replaced by `@week0/kv/worker`'s `kvFor`)
- `web/src/routes/api/bundles/runtime/$pin/$file.ts`
- `web/src/routes/api/bundles/teavm/$pin/$file.ts`
- `web/src/routes/api/bundles/$kind/$pin.ts`
- `just compute-ristretto-pin` recipe
- `just test` stays (it's integration tests, not pin management)

## Verification

**Bootstrap once (local)**

```sh
# Need both R2 and CF API creds in web/.dev.vars:
#   R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY
#   CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID / KV_NAMESPACE_ID
just publish-teavm
just publish-jdk
just publish-wpilib
just publish-practice-field
just publish-ristretto
# Each writes its artifact to R2 at <kind>/<sha>/ AND writes the
# sha to bundles:channels:preview:<kind> in KV.
just promote-prod
# Copies all five preview shas to prod (first-time only).
```

**Local dev**

```sh
just seed-local-r2
# Push R2 bytes AND seed miniflare KV channels to the local shas.
just dev
# Open a Java lesson. DevTools:
# - initial HTML has <script>sessionStorage.setItem('week0_bundles', …)
# - Network tab: /api/bundles/teavm/<sha>/compiler.wasm.gz,
#   /api/bundles/ristretto/<sha>/runtime.core.wasm — both
#   Cache-Control: public, max-age=31536000, immutable
# - Admin page /admin/bundles shows local preview shas, no prod (or
#   same-as-preview if promoted).
```

**Edit ristretto**

```sh
$EDITOR crates/runtime/foo.rs
just publish-ristretto
# Builds, computes sha, uploads to R2 at ristretto/<new-sha>/, updates
# bundles:channels:preview:ristretto in KV.
# Preview env now serves new ristretto; prod still serves whatever
# sha prod channel holds.
```

**Promote to prod**

```sh
# After manual QA on preview.week0.dev:
just promote-prod
# or, for a single bundle: just promote-prod ristretto
# Copies preview sha(s) to prod channel. Production starts serving on
# the next worker isolate warm-up.
```

**Agent workflow correctness check**

- Agent edits Rust, forgets anything: `just build` works offline, but pushing to
  main without `just publish-ristretto` means bundles.yml publishes (idempotent)
  and updates preview. Deploy is unaffected. Agents have nothing to forget.
- Agent corrupts the build: `publish-ristretto` uploads bad bytes under a new
  sha; preview shows the bad bundle; prod is unaffected until promoted. Admin
  page shows the regression candidate; promote-prod is only triggered after
  validation.

**Admin page sanity**

Open `/admin/bundles`:

- Preview column shows latest-per-kind.
- Prod column shows the released shas.
- Per-kind history lists every immutable sha ever uploaded, newest first. Cost:
  5 R2 list calls + 10 KV reads per page load.

## Non-goals

- Automatic prod promotion. Prod is explicitly moved by `just promote-prod` (or
  a future tagged-release workflow). This is the whole point of the two-channel
  design.
- Garbage-collecting old content-addressed R2 objects. Pin-free design means old
  shas stay in the bucket; they're cheap to leave and valuable for rollback. If
  storage bloats, add a separate GC that only deletes shas not referenced by
  either channel.
- Migrating `og:lastAccess:` KV keys. They already have a scope prefix; the new
  `bundles:` prefix never collides.
- Changing the `@week0/runtime` or `@week0/teavm-compiler` package shapes. Still
  need their dist/ on disk at Vite build time (JS shim imports). Stage commands
  still run in CI jobs.
- Converting the standalone profiler app
  (`packages/execution/dev/src/profiler.worker.ts`) off `?url` imports.
  Local-only; separate follow-up.

## Open question flagged (needs confirmation)

The plan defaults to **worker fetches `/api/bundles/manifest` on boot**
(simpler) rather than postMessage'ing the manifest from the main thread (one
less round trip but more plumbing). If this adds a noticeable cold-start blip,
switch to message-passing. Should be decided from a trace, not upfront.
