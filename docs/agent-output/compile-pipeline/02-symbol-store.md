# Phase 2 — Symbol store for Java autocomplete

## Context

Today the Monaco editor registers language `"java"` with zero providers —
no autocomplete, no hover, no completion. Students writing `new Sc…` get
nothing. Once phase 1 lands, the full set of resolvable class names is
cheaply discoverable: each bundle's `classlibFragment` is a TeaVM TLV
stream whose entry keys are literally internal class names
(`java/util/Scanner.class`). Walking them is O(bytes); no parser needed.

This phase plumbs those names to Monaco as a `CompletionItemProvider`,
populated from two sources:

- **Classlib names** extracted at session init from the composed
  `classlibFragment` blobs across all bundles.
- **User-compiled class names** merged in after each successful compile
  (we already get `CompiledClass[]` back from the pipeline; just thread
  its `name` field to main-thread).

v1 ships class-name completion only. Member autocomplete (methods,
fields), auto-import, and hover/definition are explicitly deferred — the
store shape is designed to accommodate them without refactor.

## Overview

A per-session symbol store indexes every Java class name currently
reachable at compile time:

- **Seeded** at session init from the composed `classlibFragment` blobs of
  each `Bundle` (phase 1).
- **Mutated** after each successful user compile.
- **Reset** when the session is disposed.

Per-session scope matches bundle scope: a CodeSim session (JDK + WPILib)
surfaces different classes than a CodeRunner session (JDK only). A single
global store would leak cross-session.

## Why this shape

- **Zero new parser.** Class names already exist as TLV keys inside
  classlibFragments and as `CompiledClass.name` in compile output. Adding
  a tree-sitter dependency to parse source for user class names doesn't
  pay for itself.
- **One-compile lag for user classes is acceptable.** Student writes a new
  class, hits Run, compile succeeds, store picks up the name. The only
  miss case is referencing a sibling class *before* the first compile.
- **Lives in the editor package**, feeds from execution events — matches
  existing ownership (store goes where the UI binding lives; extraction
  utilities go where the data lives).

## Public shape

New module `packages/editor/src/symbols/store.ts`:

```ts
import type { Accessor } from "solid-js";

export type ClassEntry = {
  /** Fully qualified: "java.util.Scanner". */
  readonly fqcn: string;
  /** Last path segment: "Scanner". */
  readonly simpleName: string;
  /** Package or empty string for default package: "java.util". */
  readonly packageName: string;
  /** Where this came from. "classlib" for bundle-provided,
   *  "user" for compiled user source. */
  readonly source: "classlib" | "user";
};

export type SymbolStore = {
  /** All known classes. Reactive. */
  readonly entries: Accessor<readonly ClassEntry[]>;
  /** Classes whose simple name matches exactly. */
  bySimpleName(name: string): readonly ClassEntry[];
  /** Classes inside a package (non-recursive). */
  inPackage(pkg: string): readonly ClassEntry[];
  /** Merge in user-compiled class names. Replaces the prior "user"
   *  set wholesale (each compile is the latest truth). */
  setUserClassNames(names: readonly string[]): void;
  /** Called on session reset — drops the user set, keeps classlib. */
  clearUserClasses(): void;
};

export function createSymbolStore(opts: {
  /** Internal names from all materialized bundles' classlibFragments
   *  (post-concat). Each entry like "java/util/Scanner" (no
   *  ".class" suffix). */
  classlibNames: readonly string[];
}): SymbolStore;
```

Helper in `@learnrobotics/execution` (new file
`packages/execution/src/classlib/names.ts`, exported via
`@learnrobotics/execution/classlib`):

```ts
/** Walk a concatenated, ungzipped TeaVM TLV classlib blob and return
 *  internal class names (e.g. "java/util/Scanner"). Pure, O(bytes). */
export function extractClasslibNames(blob: Uint8Array): string[];
```

## Plumbing CompiledClass to the main thread

Today `inner-worker.ts` discards `CompiledClass[]` at the `done` event —
only `mainClass` crosses the postMessage boundary. We fix that with a new
`ExecutionEvent` variant that carries **just the names** (the editor
doesn't need the bytes):

```ts
// packages/execution/src/types.ts — add to ExecutionEvent union
| { type: "compiled"; classNames: readonly string[] }
```

Fire ordering: `"compiling"` phase → `"compiled"` (new) → `"running"`
phase. Emitted before run starts so autocomplete reflects latest compile
even if the run then crashes.

`code-runner-store.tsx` already listens to `ExecutionEvent`s on the outer
worker; add a case for `"compiled"` that calls
`symbolStore.setUserClassNames(...)`.

## Extraction integration in `createSession`

In the Bundle refactor from `01-multi-source-classpath.md`, the session
materializes all bundles, concatenates their classlibFragments, and calls
`teavm.setSdk(combined)`. Add one line between "ungzip combined" and "call
setSdk": call `extractClasslibNames(ungzipped)`, pass the result out via a
new `PipelineHooks` hook:

```ts
export type PipelineHooks = {
  // existing...
  /** Fires once per session init with the full set of classlib class
   *  names (internal format). Not fired per-run — bundles don't change
   *  mid-session. */
  onClasslibNames?: (names: readonly string[]) => void;
};
```

`code-runner-store.tsx` wires this hook to `createSymbolStore({ ... })`.

Rationale for a hook (not an event): bundles are materialized only in the
outer worker, and we'd rather send the small `string[]` across postMessage
once than ship the whole classlib blob to main-thread for re-parsing.

## Monaco CompletionItemProvider wiring

New file `packages/editor/src/CodeEditor/javaCompletion.ts`. Registers via
`monaco.languages.registerCompletionItemProvider("java", { ... })` on the
Monaco `onMount` hook already exposed by `MonacoEditorProps.onMount`:

```ts
export function registerJavaCompletion(
  monaco: typeof import("monaco-editor"),
  store: SymbolStore,
): monaco.IDisposable;
```

v1 provider behavior:

- `triggerCharacters: ["."]` — plus invoke-based (ctrl-space).
- Each `ClassEntry` → one `CompletionItem`:
  - `label: entry.simpleName`
  - `detail: entry.fqcn`
  - `kind: monaco.languages.CompletionItemKind.Class`
  - `insertText: entry.simpleName` (no auto-import; v2)
  - `sortText`: `"0"` for user classes, `"1"` for classlib (user's own
    code surfaces first)
- No package-dot completion (`java.util.|`) in v1. Added when `inPackage`
  lookup gets wired.

Inner-class filter: v1 **includes** inner classes (names with `$`) so
autocomplete surfaces them with their dollar name. Members with `$` are
well-formed Java; showing both forms is fine.

## Lifecycle

- Store instantiated in `CodeRunnerProvider` (lives for the provider's
  lifetime, matches session lifetime).
- `onClasslibNames` hook populates once per session init.
- `"compiled"` event updates user names per successful compile.
- `reset` event clears user names via `clearUserClasses()`.
- `dispose` of the provider drops the store.

## Critical files

**Create:**
- `packages/editor/src/symbols/store.ts` — the SymbolStore + factory.
- `packages/editor/src/symbols/index.ts` — barrel.
- `packages/editor/src/CodeEditor/javaCompletion.ts` — Monaco provider.
- `packages/execution/src/classlib/names.ts` — `extractClasslibNames`.
- `packages/execution/src/classlib/index.ts` — subpath barrel.

**Edit:**
- `packages/execution/src/types.ts` — add `"compiled"` event variant and
  `onClasslibNames` hook.
- `packages/execution/src/session.ts` — fire `onClasslibNames` after
  classlib concat; emit `"compiled"` before `"running"` phase.
- `packages/execution/src/inner-worker.ts` — post `"compiled"` message
  with class names from the pipeline result.
- `packages/execution/src/worker.ts` — relay `"compiled"` to main.
- `packages/execution/src/index.ts` — export `extractClasslibNames` via
  the new `classlib` subpath.
- `packages/execution/package.json` — add `./classlib` exports entry.
- `packages/editor/src/Variants/CodeRunner/code-runner-store.tsx` —
  instantiate SymbolStore, wire hook + event, pass to Monaco.
- `packages/editor/src/CodeEditor/Monaco.tsx` — call
  `registerJavaCompletion(monaco, store)` in `onMount`, dispose on
  cleanup.
- `packages/editor/src/CodeEditor/types.ts` — thread `symbolStore` prop
  through `MonacoEditorProps`.

## Verification

1. **Unit test the TLV walker.** `packages/execution/test/classlib-names.test.ts`:
   build a small blob with 3 entries (`[u16 name_len][name][u32
   content_len][zeroes]`), assert `extractClasslibNames` returns the
   three names in order. Edge: zero-length blob returns `[]`.

2. **Unit test the store.** `packages/editor/test/symbols/store.test.ts`
   (new vitest project, jsdom env): seed 100 classlib names, assert
   `bySimpleName("Scanner")` resolves to one entry with source
   `"classlib"`. Call `setUserClassNames(["com/example/Foo"])`, assert
   `inPackage("com.example")` returns one entry with source `"user"`.
   Call `clearUserClasses()`, assert the user entry is gone.

3. **Integration test.** `web/tests/symbols-pipeline.test.ts` (new):
   drive the full pipeline, assert `onClasslibNames` fires with >100
   names including `java/util/Scanner`; compile a 2-file program;
   assert the `"compiled"` event carries both user class names.

4. **E2E smoke via Playwright** (`web/e2e/autocomplete.spec.ts` new):
   open a lesson, type `Scan` in the editor, assert the completion popup
   lists `Scanner` with detail `java.util.Scanner`. Then declare a
   `class Foo {}` in-editor, click Run (wait for compile success), retype
   `F`, assert `Foo` appears with source sort order surfaces above
   same-prefix classlib hits.

5. **Regression**: the existing suite must still pass:
   - `pnpm --filter learnrobotics-web test`
   - `pnpm --filter learnrobotics-web test:pipeline`
   - `pnpm --filter learnrobotics-web test:e2e`
   - `pnpm --filter @learnrobotics/execution test`
   - `pnpm --filter @learnrobotics/editor test` (if it exists; add if not)

6. **AI transparency log**: append an entry to
   `web/src/routes/ai-transparency.tsx` per CLAUDE.md.

## What's deliberately NOT in this plan

- **Member autocomplete** (methods, fields). Requires reading each
  class's stubbed `.class` bytes from the classlib (parse method and
  field tables, decode signatures). Store shape accommodates it (a
  `members?: MemberEntry[]` on `ClassEntry`) but v1 ships with no
  parsing. Bytes-from-classlib extraction belongs in a phase 3 doc.
- **Auto-import.** Typing `Scanner` and accepting inserts just
  `Scanner`; the user still writes `import java.util.Scanner;`
  themselves. Monaco supports post-completion text edits — defer.
- **Hover + jump-to-definition.** Orthogonal Monaco registrations
  reading the same store. Not blocked by v1 shape.
- **Multi-file parse-ahead.** If a user writes `Foo.java` referencing
  `Bar.java`, autocomplete won't know `Bar` until next successful
  compile. Acceptable one-compile lag; parsing source would eliminate
  it but cost tree-sitter.

## Dependencies

- Depends on `01-multi-source-classpath.md` landing first. The TLV blob
  concat step and `Bundle.materialize()` shape are prerequisites —
  without the refactor, there's no single place to walk classlib names.
- Nothing in `wpilib-sim/` or `plans/` depends on this; it's additive
  tooling.
