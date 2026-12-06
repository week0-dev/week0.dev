# Multi-source compile classpath for `@learnrobotics/execution`

## Context

teavm-javac (our in-browser Java compiler) resolves user source against a
single classlib blob — `compile-classlib-teavm.bin` — that TeaVM ships for
its own browser-oriented classlib. That blob is missing `java.util.Scanner`,
which breaks the in-tree "Using the Scanner" lesson
(`content/units/02-intro-to-java/09-user-input/01-using-the-scanner/`). The
runtime side already works: ristretto reads the real Corretto Scanner out of
the JDK preopen. The compile and runtime classpaths have silently diverged.

This change makes the compile-time classpath **composable** from pinned
dependency bundles, each of which contributes a classlib fragment plus
(optionally) a runtime preopen and bootstrap classpath entries. Scanner is
the acceptance case: a Corretto-derived JDK bundle supplies both the compile
fragment and the runtime preopen, so the two classpaths share one source of
truth. The infrastructure is intentionally generic — the wpilib-sim plan's
later phases drop WPILib in as a second bundle with zero changes to this
package. No WPILib wiring in this plan.

Composability is possible because the TeaVM classlib format is
`[u16 name_len][name][u32 content_len][class_bytes] × N`, gzipped.
Concatenating two valid blobs yields a valid blob.

## Public API shape

`@learnrobotics/execution` replaces `Providers` with two concepts: a
session-wide **`Engine`** (teavm wasm + ristretto cores) and a list of
pluggable **`Bundle`** objects. Hard rename, no compat shim — three
in-repo call sites updated in one PR.

```ts
// packages/execution/src/types.ts
export type FsNode = { source: Uint8Array } | { dir: Record<string, FsNode> };

export type Engine = {
  teavmWasm: () => Promise<Uint8Array | ArrayBuffer>;
  ristrettoCoreNames: readonly string[];
  ristrettoCore: (name: string) => Promise<WebAssembly.Module>;
};

export type BundleMaterialized = {
  /** Gzipped TeaVM classlib fragment (TLV format). Omit for runtime-only
   *  bundles. Concatenated across bundles in `bundles[]` order before
   *  teavm-javac's setSdk. */
  classlibFragment?: Uint8Array;
  /** Preopen subtree contributed by this bundle. Mount paths must be
   *  distinct across bundles; session init asserts this. */
  preopen?: { mountPath: string; tree: FsNode };
  /** Bootstrap classpath entries, absolute paths inside the merged
   *  preopen. Concatenated across bundles in order. */
  classpath?: readonly string[];
};

export type Bundle = {
  /** Stable identity (include the pin): `"jdk@corretto-25.0.5.1.2-min1"`. */
  readonly id: string;
  /** Exactly one bundle per session must set `javaHome: true` — its
   *  `preopen.mountPath` becomes ristretto's JAVA_HOME. Session init
   *  throws if zero or >1 bundles set the flag. */
  readonly javaHome?: boolean;
  materialize(): Promise<BundleMaterialized>;
};

export type CreateSessionOptions = {
  engine: Engine;
  bundles: readonly Bundle[];
  hooks?: PipelineHooks;
};
```

Pure composition helpers live in a new `packages/execution/src/compose.ts`
and are re-exported from `@learnrobotics/execution/compose` so the bundling
package and tests can share them:

```ts
export function concatClasslibs(fragments: readonly Uint8Array[]): Uint8Array;
export function mergePreopens(
  entries: readonly { mountPath: string; tree: FsNode }[],
): Record<string, FsNode>;
```

Worker boundary (`packages/execution/src/worker.ts`) renames
`MakeProviders` → `MakeSessionInputs`:

```ts
export type MakeSessionInputs = (post: (e: ExecutionEvent) => void) => {
  engine: Engine;
  bundles: readonly Bundle[];
};
export type StartOptions = {
  makeSessionInputs: MakeSessionInputs;
  createInnerWorker: () => Worker;
};
```

Outer worker caches the **composed** init data (one `classlibFragment`
concat, one `preopen` tree, one `classpath` array) so inner-worker respawns
after a wasm trap stay fast. The inner-worker init-message shape is
essentially unchanged — it already received `{ teavmSdk, jdk }` — just
sourced from composition instead of two separate provider calls.

New `TimingPhase` values: replace `teavm-sdk-load` + `jdk-fetch` with
one `bundles-materialize` phase (per-bundle timings surface through
`onPhase` events naming each bundle's `id`).

## Bundle artifact layout

One tarball per bundle at `/api/bundles/<kind>/<pin>`:

```
bundle.tar.gz
├── manifest.json        # { id, mountPath, classpath, javaHome? }
├── classlib.bin.gz      # TeaVM TLV format; optional
└── preopen/             # files mounted at manifest.mountPath; optional
    └── ...
```

Session's `materialize()` for a web-fetched bundle:
1. Fetch tarball from `/api/bundles/<kind>/<pin>`
2. Parse tar, split into `manifest.json` + `classlib.bin.gz` + `preopen/*`
3. Return `BundleMaterialized` with those three fields plumbed from manifest

Single-fetch, single-artifact, single-pin per bundle. The R2 route
(`web/src/routes/api/bundles/$kind/$pin.ts`) is unchanged — still serves
`bundle.tar.gz`. `VALID_KINDS` already includes `"library"` for the
future; we add nothing today.

## Corretto classlib build pipeline

`packages/bundling/` grows a stubbed-classfile emitter. Decision from
clarifying Q: **ship bodyless stubs, not full Corretto .class files.** The
compile blob is ~500 KB gzipped instead of ~5-8 MB. Cost: classfile
parser/writer in the build pipeline.

Build flow in `packages/bundling/src/build-jdk.ts`, after the existing
jlink step:

1. Walk `jmods/java.base.jmod` + `jmods/jdk.zipfs.jmod` (ZIP format; use
   existing tar/zip infra or add a small ZIP reader).
2. For each `.class` entry, run the stub-stripper:
   - Preserve: constant pool, access flags, this/super/interfaces, fields
     (with `ConstantValue`, `Signature`, annotation attrs), methods
     (signatures + `Signature`, `Exceptions`, annotation attrs,
     `MethodParameters`, `AnnotationDefault`), class-level `Signature`,
     `InnerClasses`, annotation attrs, `NestHost`, `NestMembers`,
     `PermittedSubclasses`, `Record`.
   - Drop on methods: `Code` and everything inside it (`LineNumberTable`,
     `StackMapTable`, `LocalVariableTable`, `LocalVariableTypeTable`).
   - Drop class-level: `SourceFile`, `SourceDebugExtension`,
     `BootstrapMethods` (only used from `Code`).
3. Emit TLV entry: `[u16 name_len][internal/Name.class][u32 len][bytes]`.
4. Concatenate all entries, gzip → `classlib.bin.gz`.
5. Pack into `bundle.tar.gz` alongside the existing jlink output tree
   (`release`, `lib/modules`) and a new `manifest.json`.

Classfile editor implementation: write it in TypeScript — pure byte-munging
on `DataView`, no parser crate needed. Scope is ~400 lines; `jvm/parser`
spec reference is JVMS §4. New file:
`packages/bundling/src/classfile/strip.ts`. Unit-test with a round-trip:
parse → strip → parse → assert public signatures preserved.

Open corner cases to handle explicitly (unit tests):
- Module classes (`module-info.class`): drop entirely from the compile
  blob — teavm-javac resolves in unnamed-module mode.
- Classes carrying `BootstrapMethods` because of indy in methods we're
  about to strip: drop the attribute along with `Code`.
- Constant pool entries referenced only from stripped `Code`: optional
  prune (shrinks blob further); not required for correctness.

Bundling CLI gains:
- `build-classlib <jmod...>` — generic jmod/jar → TLV classlib emitter
  (reusable by any future dep).
- `build-jdk` — extended to produce `classlib.bin.gz` and package into
  the new tarball layout.

`packages/bundling/src/catalog.ts` stays near-identical: `RUNTIME_BUNDLES`
already models `{ kind, pin, source }` per bundle. `pins.ts` unchanged.

## Migration mechanics

**Three call sites** build the new `Engine` + `Bundle[]` shape:

- `web/src/lib/providers.ts` — one `jdkBundle`: fetch
  `/api/bundles/jdk/<JDK_PIN>`, parse tar in a new helper
  `parseBundleTar()` (similar to existing `web/src/lib/bundles/`), return
  `{ id: "jdk@<pin>", javaHome: true, materialize: ... }`. The `engine`
  object carries teavmWasm + ristretto cores as today.
- `packages/execution/dev/src/profiler.worker.ts` — mirrors the web shape;
  fetches from `/__fixtures__/jdk/<pin>` as today.
- `web/tests/fixtures/jdk-cache.ts` — renames `jdkPreopenFixture` to
  `jdkBundleFixture`, returns a `Bundle` object.

**Delete:**
- `packages/execution/src/types.ts`: `Providers` type.
- `packages/execution/src/worker.ts`: `MakeProviders` type.
- `packages/bundling/src/catalog.ts`: `TEAVM_FILES` entries for
  `compile-classlib-teavm.bin` (TeaVM's trimmed blob — replaced).
  Keep `runtime-classlib-teavm.bin` (teavm-javac's own runtime classlib,
  still needed to execute teavm-javac itself).
- `packages/webassembly/teavm-compiler/dist/compile-classlib-teavm.bin`
  stops being staged. Vite URL import is deleted from both workers.

**Pattern for the three updated call sites** (same change, three places):
construct `{ engine, bundles: [jdkBundle] }`, pass to `startExecutionWorker`
or directly to `createSession`. For tests: `jdkBundleFixture()` instead of
`jdkPreopenFixture()`. No other API in `@learnrobotics/execution` is
affected.

## Critical files

- `packages/execution/src/types.ts` — rewrite `Providers` → `Engine`, add
  `Bundle`, `BundleMaterialized`, `CreateSessionOptions`.
- `packages/execution/src/session.ts` — accept new `CreateSessionOptions`;
  move classlib concat + preopen merge into init path; validate
  `javaHome` invariant; emit per-bundle `bundles-materialize` timings.
- `packages/execution/src/worker.ts` — rename `MakeProviders`, materialise
  bundles outer-side and cache composed form for inner respawns.
- `packages/execution/src/inner-worker.ts` — init-message shape stays
  `{ teavmWasm, teavmSdk, ristrettoModules, jdk }` but the two "sdk" and
  "jdk" fields are now outer-composed; no logic change inside inner.
- `packages/execution/src/compose.ts` — new. `concatClasslibs`,
  `mergePreopens`. Pure.
- `packages/execution/src/index.ts` — re-export new types; add
  `./compose` subpath export.
- `packages/execution/dev/src/profiler.worker.ts` — new shape.
- `web/src/lib/providers.ts` + `web/src/lib/bundles/` — new shape; tar
  parsing understands `manifest.json` + `classlib.bin.gz`.
- `web/tests/fixtures/jdk-cache.ts` — new fixture builder.
- `web/tests/pipeline.test.ts`, `session-reuse.test.ts`,
  `pipeline-bench.test.ts`, `stdin.test.ts` — new fixture call sites.
- `packages/bundling/src/classfile/strip.ts` — new. Bodyless-stub emitter.
- `packages/bundling/src/build-classlib.ts` — new. Generic jmod/jar →
  classlib.bin.gz.
- `packages/bundling/src/commands/build-jdk.ts` — produces new bundle
  tarball layout with `classlib.bin.gz` + `manifest.json`.
- `packages/bundling/src/catalog.ts` — drop `compile-classlib-teavm.bin`
  from `TEAVM_FILES`. Bump `JDK_PIN` once (new layout = new pin suffix).
- `packages/webassembly/teavm-compiler/package.json` — drop the
  `compile-classlib-teavm.bin` export; the file no longer stages here.
- `content/ai-transparency` → `web/src/routes/ai-transparency.tsx` —
  append entry (per CLAUDE.md).

## Verification

Build + bench + test matrix, in order:

1. **Classfile stripper unit tests.** Round-trip a representative Corretto
   class (e.g. `java/util/Scanner.class`): parse original → strip → parse
   stub → assert every public/protected method + field signature
   present, assert `Code` attrs absent, assert `ConstantValue` on
   `static final` fields preserved. `pnpm --filter @learnrobotics/bundling test`.

2. **Build fresh JDK bundle locally.** `just build-jdk-bundle` →
   `packages/bundling/dist/jdk/<pin>/bundle.tar.gz` contains
   `manifest.json`, `classlib.bin.gz`, `preopen/`. Untar and confirm
   `classlib.bin.gz` is <1 MB gzipped.

3. **Scanner end-to-end.** Add to `web/tests/pipeline.test.ts`:
   ```java
   import java.util.Scanner;
   class Main { public static void main(String[] a) {
     Scanner s = new Scanner("hello world"); System.out.println(s.next()); } }
   ```
   `pnpm --filter learnrobotics-web test:pipeline` must compile cleanly
   and print "hello". If TeaVM javac rejects any stubbed signature, the
   stripper over-stripped.

4. **Multi-bundle composition test.** Add a `web/tests/multi-bundle.test.ts`
   that constructs a synthetic second `Bundle` (empty preopen, tiny
   hand-built classlib fragment containing one dummy class
   `com/example/Hello.class`), composes with the real JDK bundle, imports
   `com.example.Hello` from user Java, confirms it compiles. Exercises
   the composition path even without WPILib.

5. **No regression.** Run the existing suite:
   - `pnpm --filter learnrobotics-web test` (vitest + storybook)
   - `pnpm --filter learnrobotics-web test:pipeline`
   - `pnpm --filter learnrobotics-web test:bench` — compare `vm-run` and
     `teavm-compile` numbers against prior run; classlib concat should
     add <5 ms to init, nothing to the hot path.
   - `cargo test --workspace --exclude profile` (no changes expected).
   - `pnpm --filter @learnrobotics/execution test` (timings/classify).

6. **Playwright.** `pnpm --filter learnrobotics-web test:e2e` — ensures
   the production code-runner path still runs (the new providers.ts is
   in that code path).

7. **Dev harness smoke.** `just profile` → open http://localhost:5174,
   hit Run with a Scanner-using program. Phase timings panel should
   show one `bundles-materialize` sub-phase listing the JDK bundle by id.

8. **R2 artifact.** Not shipped to real R2 as part of this plan — the
   new bundle layout stays local until a follow-up uploads it. Local
   miniflare seeding (`just seed-local-r2`) works against the newly
   built local bundle.
