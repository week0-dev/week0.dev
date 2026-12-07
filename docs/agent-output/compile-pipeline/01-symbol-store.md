# Phase 1 — Symbol store for Java autocomplete

## Context

Today the Monaco editor registers language `"java"` with zero providers —
no autocomplete, no hover, no completion. Students writing `new Sc…` get
nothing. The set of resolvable class names is _already_ cheaply
discoverable: `compile-classlib-teavm.bin` ships today in TeaVM TLV
format, whose entry keys are literally internal class names
(`java/util/Scanner.class`). Walking them is O(bytes); no parser needed.

This phase plumbs those names to Monaco as a `CompletionItemProvider`,
populated from two sources:

- **Classlib names** extracted at session init from the current
  `teavmSdk` blob. When `02-multi-source-classpath.md` lands later and
  replaces `teavmSdk` with composed `Bundle.classlibFragment`s, the
  extractor retargets transparently (same TLV format) — no API change.
- **User-compiled class names** merged in after each successful compile
  (we already get `CompiledClass[]` back from the pipeline; just thread
  its `name` field to main-thread).

v1 ships class-name completion **plus a typedef hover** (shown both in
the completion dropdown's expanded docs panel and on in-editor hover
over a class name). Member autocomplete (methods, fields), auto-import,
and Javadoc description text are explicitly deferred — the store shape
is designed to accommodate them without refactor.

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
  miss case is referencing a sibling class _before_ the first compile.
- **Lives in the editor package**, feeds from execution events — matches
  existing ownership (store goes where the UI binding lives; extraction
  utilities go where the data lives).

## Public shape

New module `packages/editor/src/symbols/store.ts`:

```ts
import type { Accessor } from "solid-js";

export type ClassKind =
  "class" | "interface" | "enum" | "record" | "annotation";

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
  /** Decoded from the classfile's access_flags + attributes at ingest
   *  time. Absent only for user classes whose compile hasn't landed
   *  yet (we have the name from source parse but not the class file). */
  readonly kind?: ClassKind;
  /** Modifiers from access_flags: `public`, `final`, `abstract`,
   *  `sealed`, `static`. In Java source order. */
  readonly modifiers?: readonly string[];
  /** Internal name of the superclass (e.g. "java/lang/Object"). Absent
   *  for interfaces and for user classes we haven't parsed. */
  readonly superInternal?: string;
  /** Internal names of implemented interfaces. */
  readonly interfacesInternal?: readonly string[];
  /** Raw generic signature string from the classfile's `Signature`
   *  attribute, JVMS §4.7.9.1 shape. Decoded lazily on hover —
   *  storing the raw string keeps the ingest step fast. */
  readonly signatureRaw?: string;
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

Helper in `@week0/execution` (new file
`packages/execution/src/core/classlib/names.ts`, exported via
`@week0/execution/classlib`):

```ts
/** Walk a concatenated, ungzipped TeaVM TLV classlib blob and return
 *  internal class names (e.g. "java/util/Scanner"). Pure, O(bytes). */
export function extractClasslibNames(blob: Uint8Array): string[];

/** Deeper walk: for each TLV entry, also parse the classfile's
 *  constant pool + access_flags + supertypes + Signature attribute.
 *  Still O(bytes) with a small constant — we read the classfile
 *  header and the attributes we care about, never the method bodies.
 *  Reuses the classfile-stripper logic from phase 2's
 *  `packages/bundling/src/classfile/strip.ts` for header parsing. */
export type ClasslibEntryMetadata = {
  internalName: string;
  kind: "class" | "interface" | "enum" | "record" | "annotation";
  modifiers: readonly string[];
  superInternal?: string;
  interfacesInternal: readonly string[];
  signatureRaw?: string;
};
export function extractClasslibEntries(
  blob: Uint8Array,
): ClasslibEntryMetadata[];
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

Works against **today's** `teavmSdk` bytes — no dependency on the Bundle
refactor (`02-multi-source-classpath.md`). `compile-classlib-teavm.bin`
is already the TeaVM TLV format; `extractClasslibNames` is format-only
and doesn't care whether the blob came from TeaVM's playground or from
a composed Corretto-derived Bundle.

Today, in `session.ts`: right after the `teavmSdk` fetch resolves and
is ungzipped (that happens inside the teavm runtime's `setSdk`; we
ungzip a second time here, or lift the ungzip out and share it — small
refactor), call `extractClasslibNames(ungzipped)` and fire a new
`PipelineHooks` hook:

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

Rationale for a hook (not an event): classlib bytes are only present in
the outer worker, and we'd rather send the small `string[]` across
postMessage once than ship the whole classlib blob to main-thread for
re-parsing.

The classfile-metadata extraction (`extractClasslibEntries`) runs in
the same place — the outer worker during session init — because the
classlib bytes only exist there. We pipe a second hook:

```ts
export type PipelineHooks = {
  // existing + onClasslibNames...
  /** Fires alongside `onClasslibNames` with per-class metadata
   *  (kind, modifiers, supertypes, raw generic signature). Deferred
   *  payload — the store can start serving autocomplete from
   *  `onClasslibNames` before this resolves. */
  onClasslibEntries?: (entries: readonly ClasslibEntryMetadata[]) => void;
};
```

Two hooks instead of one because the richer walk is slower (needs
constant-pool parsing per entry) — we want autocomplete to light up as
soon as names are ready, and hover to improve a moment later. The
`SymbolStore` handles both: names first, metadata-patch as a reactive
upgrade.

### When `02-multi-source-classpath.md` lands

The call site moves from "after `teavmSdk` fetch" to "after
concatenating all bundles' `classlibFragment`s". The hook shape doesn't
change; the input bytes widen (from TeaVM's trimmed classlib to the
Corretto-derived + composed-bundle classlib). Student-visible impact: a
lot more classes in autocomplete (Scanner appears) — zero code change
in `@week0/editor`.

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
  - `kind: monaco.languages.CompletionItemKind.{Class,Interface,Enum,Struct,…}`
    picked from `entry.kind`
  - `insertText: entry.simpleName` (no auto-import; v2)
  - `sortText`: `"0"` for user classes, `"1"` for classlib (user's own
    code surfaces first)
  - `documentation: renderTypedef(entry)` — markdown block, see below.
    Shown in the completion dropdown's expanded docs panel; the panel
    opens when the user presses Ctrl+Space with the dropdown already
    visible (or moves to an item while the panel is pinned open).
- No package-dot completion (`java.util.|`) in v1. Added when `inPackage`
  lookup gets wired.

Inner-class filter: v1 **includes** inner classes (names with `$`) so
autocomplete surfaces them with their dollar name. Members with `$` are
well-formed Java; showing both forms is fine.

## Monaco HoverProvider wiring

New file `packages/editor/src/CodeEditor/javaHover.ts`. Registered the
same way as the completion provider:

```ts
export function registerJavaHover(
  monaco: typeof import("monaco-editor"),
  store: SymbolStore,
): monaco.IDisposable;
```

On hover, `provideHover(model, position)`:

1. `monaco.editor.getWordAtPosition(position)` → identifier under
   cursor. If no word, return `null`.
2. `store.bySimpleName(word)` → candidate entries. If multiple match
   (e.g. `List` in `java.util.List` and `java.awt.List`), emit one
   markdown block per candidate separated by `---`.
3. Build the hover payload as a single `IMarkdownString` with a
   `supportHtml: false` fenced Java code block + a trailing citation
   line:

   ````
   ```java
   public final class java.util.Scanner
       implements Iterator<String>, Closeable
   ```
   *from `java.base` (classlib)*
   ````

4. Return `{ contents: [md], range }` where `range` spans the
   identifier.

Shared rendering helper `renderTypedef(entry: ClassEntry): string`
used by both the completion provider's `documentation` field and the
hover provider. One source of truth for the typedef formatting.

### What the typedef line contains in v1

- Visibility + modifier keywords from `entry.modifiers` (`public`,
  `final`, `abstract`, `sealed`, `static`).
- Kind keyword: `class` / `interface` / `enum` / `record` /
  `@interface`.
- Fully-qualified name.
- Decoded `extends` + `implements` clauses from `signatureRaw`
  (preferred — carries generics) or falling back to
  `superInternal` + `interfacesInternal` when no `Signature`
  attribute exists.

Generic-signature decoder lives at
`packages/execution/src/core/classlib/signatures.ts`. ~150 LoC;
handles the subset JVMS §4.7.9.1 defines for class-level signatures
(type parameters + superclass signature + superinterface signatures).
Does **not** handle method/field signatures — that's phase 3 scope.

### What hover does NOT show in v1

- **Javadoc description text.** No `.class` file carries Javadoc —
  it's stripped at compile. Options for a later phase (phase 3):
  (a) build-time Javadoc index extracted from OpenJDK's `src.zip`
  into a sibling `javadoc.json` per bundle (~2–5 MB gzipped for
  `java.base`); (b) fetch on demand from docs.oracle.com (reject —
  network dependency); (c) ship WPILib's javadoc jar when we get to
  that bundle.
- **Member signatures** (method/field tooltips inside a class
  context). Member autocomplete is phase 3; member hover comes with
  it.
- **Definition navigation** (Ctrl+click → go to source). Requires a
  source index per class, not just metadata. Separate phase.

User-written classes: for classes parsed from the active source
(future enhancement — see `What's deliberately NOT in this plan`),
we additionally extract their `/** */` Javadoc via
`prettier-plugin-java`'s AST (already installed in
`@week0/editor`'s deps) and surface it in the hover. User code gets
real descriptions in v1 even though JDK classes don't.

## Lifecycle

- Store instantiated in `CodeRunnerProvider` (lives for the provider's
  lifetime, matches session lifetime).
- `onClasslibNames` hook populates once per session init.
- `"compiled"` event updates user names per successful compile.
- `reset` event clears user names via `clearUserClasses()`.
- `dispose` of the provider drops the store.

## Critical files

Paths reflect the post-restructure layout (`src/core/*` + `src/worker/*`
split landed; see `docs/agent-output/execution-package-restructure.md`
if present, otherwise just read `packages/execution/src/`).

**Create:**

- `packages/editor/src/symbols/store.ts` — the SymbolStore + factory.
- `packages/editor/src/symbols/index.ts` — barrel.
- `packages/editor/src/symbols/renderTypedef.ts` — shared markdown
  builder used by both completion-item `documentation` and hover
  payload.
- `packages/editor/src/CodeEditor/javaCompletion.ts` — Monaco
  completion provider.
- `packages/editor/src/CodeEditor/javaHover.ts` — Monaco hover
  provider.
- `packages/execution/src/core/classlib/names.ts` — `extractClasslibNames`.
- `packages/execution/src/core/classlib/entries.ts` —
  `extractClasslibEntries` (classfile header + supertypes + Signature
  attribute).
- `packages/execution/src/core/classlib/signatures.ts` — generic
  signature decoder (JVMS §4.7.9.1, class-level subset).
- `packages/execution/src/core/classlib/index.ts` — subpath barrel.

**Edit:**

- `packages/execution/src/core/types.ts` — add `"compiled"` event
  variant, `ClasslibEntryMetadata` type, and `onClasslibNames` +
  `onClasslibEntries` hooks.
- `packages/execution/src/core/session.ts` — fire both classlib hooks
  during init (names synchronous, entries can be async); emit
  `"compiled"` before `"running"` phase.
- `packages/execution/src/worker/inner.ts` — post `"compiled"` message
  with class names from the pipeline result.
- `packages/execution/src/worker/outer.ts` — relay `"compiled"` to
  main; forward classlib hooks via the init path's hook factory.
- `packages/execution/src/index.ts` — export classlib helpers via new
  subpath.
- `packages/execution/package.json` — add `./classlib` exports entry.
- `packages/editor/src/Variants/CodeRunner/code-runner-store.tsx` —
  instantiate SymbolStore, wire both hooks + `"compiled"` event, pass
  store to Monaco.
- `packages/editor/src/CodeEditor/Monaco.tsx` — call
  `registerJavaCompletion(monaco, store)` and
  `registerJavaHover(monaco, store)` in `onMount`, dispose both on
  cleanup.
- `packages/editor/src/CodeEditor/types.ts` — thread `symbolStore`
  prop through `MonacoEditorProps`.

## Verification

1. **Unit test the TLV walker.** `packages/execution/test/classlib-names.test.ts`:
   build a small blob with 3 entries (`[u16 name_len][name][u32
content_len][zeroes]`), assert `extractClasslibNames` returns the
   three names in order. Edge: zero-length blob returns `[]`.

2. **Unit test the classfile-metadata walker.**
   `packages/execution/test/classlib-entries.test.ts`: fixture
   classfile for a public final class with one interface and a
   generic signature. Assert `kind === "class"`, `modifiers`
   contains `"public"` + `"final"`, `superInternal === "java/lang/Object"`,
   interfaces list matches, `signatureRaw` is non-empty.

3. **Unit test the signature decoder.**
   `packages/execution/test/classlib-signatures.test.ts`: pin the
   renderer on `"<E:Ljava/lang/Object;>Ljava/util/AbstractList<TE;>;Ljava/util/List<TE;>;"`
   → produces `class <E> extends AbstractList<E> implements List<E>`.

4. **Unit test the store.** `packages/editor/test/symbols/store.test.ts`
   (new vitest project, jsdom env): seed 100 classlib names, assert
   `bySimpleName("Scanner")` resolves to one entry with source
   `"classlib"`. Call `setUserClassNames(["com/example/Foo"])`, assert
   `inPackage("com.example")` returns one entry with source `"user"`.
   Call `clearUserClasses()`, assert the user entry is gone. Separately,
   patch an existing classlib entry with metadata and assert
   `entries()` reactively picks up the kind + modifiers upgrade.

5. **Unit test the typedef renderer.**
   `packages/editor/test/symbols/renderTypedef.test.ts`: snapshot
   typical shapes — plain class, generic class, interface, enum,
   sealed class, record. Markdown output stays stable across
   refactors.

6. **Integration test.** `packages/execution/node/tests/symbols-pipeline.test.ts`
   (Node mode, same harness as `pipeline.test.ts`): drive the full
   pipeline, assert `onClasslibNames` fires with >100 names including
   `java/util/Scanner`, assert `onClasslibEntries` fires with the same
   count and Scanner's entry has `kind === "class"`. Compile a 2-file
   program; assert the `"compiled"` event carries both user class
   names.

7. **E2E smoke via Playwright** (`web/e2e/autocomplete.spec.ts` new):
   open a lesson, type `Scan` in the editor, assert the completion
   popup lists `Scanner` with detail `java.util.Scanner`. Press
   Ctrl+Space again (docs panel) → assert the docs panel contains
   `class java.util.Scanner`. Hover `Scanner` in source → assert
   tooltip contains the typedef line. Then declare a `class Foo {}`
   in-editor, click Run (wait for compile success), retype `F`,
   assert `Foo` appears with source sort order surfaces above
   same-prefix classlib hits.

8. **Regression**: the existing suite must still pass:
   - `pnpm --filter week0-web test`
   - `pnpm --filter week0-web test:pipeline`
   - `pnpm --filter week0-web test:e2e`
   - `pnpm --filter @week0/execution test`
   - `pnpm --filter @week0/editor test` (if it exists; add if not)

9. **AI transparency log**: append an entry to
   `web/src/routes/ai-transparency.tsx` per CLAUDE.md.

## What's deliberately NOT in this plan

- **Javadoc description text on JDK classes.** Classfiles don't carry
  Javadoc (stripped at compile). Getting it means a build-time
  extractor over OpenJDK's `src.zip` emitting a sibling
  `javadoc.json`. Scoped to phase 3. v1 hover shows only the typedef
  line.
- **Member autocomplete + member hover** (methods, fields). Requires
  reading each class's method and field tables from the classlib, not
  just the header. Store shape accommodates it (a
  `members?: MemberEntry[]` on `ClassEntry`) but v1 ships with no
  method-table parsing. Phase 3.
- **Auto-import.** Typing `Scanner` and accepting inserts just
  `Scanner`; the user still writes `import java.util.Scanner;`
  themselves. Monaco supports post-completion text edits — defer.
- **Jump-to-definition** (Ctrl+click → navigate). Requires a source
  index per class, not just metadata. Separate phase.
- **User-source parse-ahead via `prettier-plugin-java`.** Would
  surface user class names without the compile-lag and let us pull
  Javadoc from `/** */` for the hover. Punted to a small follow-up
  within phase 1 scope — the parser is already installed, this is
  mostly plumbing. Not a separate phase.
- **Multi-file parse-ahead for files the editor hasn't opened.**
  `Foo.java` references `Bar.java` the editor hasn't seen yet —
  autocomplete won't know `Bar` until next successful compile.
  Acceptable one-compile lag.

## Dependencies

- **Independent of `02-multi-source-classpath.md`.** The TLV extractor
  works against today's `compile-classlib-teavm.bin` and transparently
  retargets to the composed Bundle output when phase 2 lands — no API
  change, no editor-side rewiring.
- Nothing in `wpilib-sim/` or `plans/` depends on this; it's additive
  tooling.
- Ordering intent: ship this first so autocomplete value lands before
  the bigger Bundle refactor, and so phase 2's work isn't on the
  critical path for anyone wanting better editor UX.
