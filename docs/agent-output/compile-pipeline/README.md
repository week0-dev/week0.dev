# Compile pipeline — plan series

Long-form plans for how Java source becomes executed bytecode in this
project: what the compiler resolves against, what the editor knows about
that resolution, and how both scale as we add dependencies.

Each numbered phase is its own file — scope, package layout, verification.
Later phases get written when their turn approaches so the plan doesn't rot
before we reach it.

For the full cross-series picture (compile → run → understand, including
how this series relates to `wpilib-sim/`), see
[`../java-tooling.md`](../java-tooling.md).

## Order + status

| #   | Phase                                                                    | Deps | Status  | Plan                                                         |
| --- | ------------------------------------------------------------------------ | ---- | ------- | ------------------------------------------------------------ |
| 1   | Symbol store for Java autocomplete (Monaco provider + per-session index) | —    | written | [01-symbol-store.md](01-symbol-store.md)                     |
| 2   | Multi-source compile classpath (Bundle API + Corretto-derived classlib)  | —    | written | [02-multi-source-classpath.md](02-multi-source-classpath.md) |

Phase 1 ships against today's `compile-classlib-teavm.bin`; phase 2
replaces that with a composed Corretto-derived classlib and unlocks
WPILib-as-a-Bundle for the `wpilib-sim/` series. The two phases are
independent — either can land first — but phase 2 widens phase 1's
index materially (Scanner, every Corretto class).

## Directional commitments

These aren't up for debate without an explicit re-think — the rest of the
plans assume them:

- **Compile and runtime classpaths share one source of truth.** Each
  dependency is a `Bundle` that contributes both a compile fragment (TeaVM
  TLV classlib format) and a runtime preopen subtree. Divergence is
  structurally impossible.
- **Composition is append-only.** TeaVM's classlib blob format is a flat
  TLV stream; concatenating two valid blobs yields a valid blob. Adding a
  new dependency is "append to the bundle list"; no central classlib has
  to grow a case for it.
- **Opt-in weight.** CodeRunner sessions get the JDK bundle only. CodeSim
  and future variants opt into heavier bundles (WPILib, vendor libs). The
  base pipeline pays nothing for infra it doesn't use.
- **Editor tooling reads from the same source as the compiler.** Class
  names, members, and (later) signatures surface to Monaco via a
  per-session symbol store populated from the materialized classlib
  bundles. One index, one truth; new bundles automatically widen
  autocomplete without touching editor code.
- **No in-tree Java parser.** User-written class names come from compile
  output (`CompiledClass[]`), not from parsing source. One-compile lag is
  acceptable; a tree-sitter dependency isn't warranted for the lag we'd
  save.

## Why a series, not one doc

The compile pipeline, symbol store, and future IntelliSense features share
one abstraction (the Bundle) but have independent delivery schedules.
Per-phase docs keep each piece's scope visible without forcing a rewrite
when a later phase learns something.

## Dependency on other series

- **`wpilib-sim/`** depends on phase 2 of this series. WPILib arrives as
  a second Bundle; the Bundle abstraction is the prerequisite. See
  `../java-tooling.md` for the full phase order across both series.
- **`plans/`** (IDE-surface roadmap — theme, workbench, keybindings,
  command palette, preferences) is independent. Phase 1's Monaco
  completion provider lives inside the editor package the IDE roadmap
  produces, but neither series blocks the other.
