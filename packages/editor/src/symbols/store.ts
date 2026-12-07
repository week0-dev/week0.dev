// Per-session symbol store. Indexes Java class names from two
// sources — classlib (bundle-provided, seeded at session init) and
// user source (compiled by the student).
//
// Shape is deliberately narrow for v1: class-name-level only. Member
// autocomplete (methods, fields) + Javadoc text are deferred to phase
// 3. The type shape has optional slots ready for both so a later
// upgrade is purely additive.

import { createSignal, type Accessor } from "solid-js";
import type { ClasslibEntryMetadata, ClassKind } from "@week0/execution";

export type { ClassKind };

export type ClassEntry = {
  /** Fully qualified Java source form: `java.util.Scanner`. */
  readonly fqcn: string;
  /** Last path segment: `Scanner`. */
  readonly simpleName: string;
  /** Package or empty string for the default package: `java.util`. */
  readonly packageName: string;
  /** Where this came from. */
  readonly source: "classlib" | "user";
  /** From the classfile's access_flags + attributes; present only for
   *  classlib entries where metadata has landed. User-compiled
   *  classes currently surface without a kind (we have the name but
   *  not the class bytes main-thread-side). */
  readonly kind?: ClassKind;
  /** Modifier keywords in source order (subset of `public`, `final`,
   *  `abstract`, `sealed`). */
  readonly modifiers?: readonly string[];
  /** Internal name of the superclass. */
  readonly superInternal?: string;
  /** Internal names of implemented interfaces. */
  readonly interfacesInternal?: readonly string[];
  /** Raw generic signature string (JVMS §4.7.9.1). */
  readonly signatureRaw?: string;
  /** For user-source entries: the extends-clause text, source-form
   *  (e.g. `ArrayList<String>`). Preferred by the renderer over
   *  `superInternal` when present — carries generics the classfile
   *  path has to decode from `signatureRaw`. */
  readonly extendsSource?: string;
  /** For user-source entries: each implements-clause element, source-
   *  form. Preferred by the renderer over `interfacesInternal` when
   *  present. */
  readonly implementsSource?: readonly string[];
  /** First paragraph of the Javadoc-style Javadoc above the declaration.
   *  User-source entries populate this via the tree-sitter pass;
   *  classlib entries don't carry Javadoc (stripped at compile) and
   *  leave it undefined until phase 3's Javadoc index lands. */
  readonly javadoc?: string;
};

export type UserClassMetadata = {
  internalName: string;
  simpleName: string;
  packageName: string;
  kind: ClassKind;
  modifiers: readonly string[];
  extendsSource?: string;
  implementsSource?: readonly string[];
  javadoc?: string;
};

export type SymbolStore = {
  /** All known classes. Reactive. */
  readonly entries: Accessor<readonly ClassEntry[]>;
  /** Classes whose simple name matches exactly. */
  bySimpleName(name: string): readonly ClassEntry[];
  /** Classes inside a package (non-recursive). */
  inPackage(pkg: string): readonly ClassEntry[];
  /** Direct lookup by fully-qualified name. */
  byFqcn(fqcn: string): ClassEntry | undefined;
  /** Seed/replace the classlib layer. Call once per session init with
   *  the fast names-only pass; call again once metadata lands to
   *  upgrade entries in place. */
  setClasslibNames(internalNames: readonly string[]): void;
  /** Patch classlib entries with metadata from the richer walk.
   *  Internal names that don't already have a names-seeded entry get
   *  skipped (names should always be seeded first). */
  setClasslibEntries(entries: readonly ClasslibEntryMetadata[]): void;
  /** Merge in user-compiled class names. Replaces the prior "user"
   *  set wholesale (each successful compile is the latest truth).
   *  Callers that have richer data from a source parse should call
   *  `setUserClassEntries` instead — this method exists for the
   *  compile-event path which carries names only. */
  setUserClassNames(internalNames: readonly string[]): void;
  /** Merge in parsed user-source entries with full metadata. Shares
   *  the same "user" layer as `setUserClassNames` — latest write
   *  wins. Preferred over `setUserClassNames` when the caller has
   *  parsed source (richer typedef rendering). */
  setUserClassEntries(entries: readonly UserClassMetadata[]): void;
  /** Replace the per-file import map wholesale. Keys are source file
   *  paths; values are FQCN import lists (static filtered, wildcards
   *  preserved as `"java.util.*"`). */
  setFileImports(imports: Record<string, readonly string[]>): void;
  /** Imports declared in `path`. Reactive: subscribes to the signal
   *  that `setFileImports` updates. */
  importsForFile(path: string): readonly string[];
  /** Called on session reset — drops the user set, keeps classlib. */
  clearUserClasses(): void;
};

function internalToFqcn(internal: string): {
  fqcn: string;
  simpleName: string;
  packageName: string;
} {
  const fqcn = internal.replace(/\//g, ".").replace(/\$/g, ".");
  const lastDot = fqcn.lastIndexOf(".");
  if (lastDot === -1) {
    return { fqcn, simpleName: fqcn, packageName: "" };
  }
  return {
    fqcn,
    simpleName: fqcn.slice(lastDot + 1),
    packageName: fqcn.slice(0, lastDot),
  };
}

function buildEntry(
  internal: string,
  source: "classlib" | "user",
  meta?: ClasslibEntryMetadata,
): ClassEntry {
  const names = internalToFqcn(internal);
  return {
    ...names,
    source,
    kind: meta?.kind,
    modifiers: meta?.modifiers,
    superInternal: meta?.superInternal,
    interfacesInternal: meta?.interfacesInternal,
    signatureRaw: meta?.signatureRaw,
  };
}

export function createSymbolStore(opts?: {
  classlibNames?: readonly string[];
}): SymbolStore {
  // Three logical layers keyed by internal name:
  //   classlib: seeded at init, upgraded by metadata
  //   user: swapped wholesale on each successful compile
  // We merge them on read into one reactive snapshot. Classlib is
  // intentionally keyed by *internal* name rather than FQCN so inner
  // classes (`java/util/Map$Entry`) stay distinct from their outer
  // class's FQCN (`java.util.Map`).
  let classlib = new Map<string, ClassEntry>();
  let user = new Map<string, ClassEntry>();

  const [snapshot, setSnapshot] = createSignal<readonly ClassEntry[]>([]);
  const [fileImports, setFileImportsSignal] = createSignal<
    Record<string, readonly string[]>
  >({});

  const rebuild = () => {
    const combined: ClassEntry[] = [];
    for (const e of classlib.values()) combined.push(e);
    // User classes override classlib on FQCN collisions — the student's
    // own code wins. Rare in practice.
    const classlibFqcns = new Set(combined.map((c) => c.fqcn));
    for (const e of user.values()) {
      if (!classlibFqcns.has(e.fqcn)) combined.push(e);
    }
    setSnapshot(combined);
  };

  if (opts?.classlibNames) {
    for (const n of opts.classlibNames) {
      classlib.set(n, buildEntry(n, "classlib"));
    }
    rebuild();
  }

  return {
    entries: snapshot,
    bySimpleName(name) {
      return snapshot().filter((e) => e.simpleName === name);
    },
    inPackage(pkg) {
      return snapshot().filter((e) => e.packageName === pkg);
    },
    byFqcn(fqcn) {
      return snapshot().find((e) => e.fqcn === fqcn);
    },
    setClasslibNames(names) {
      const next = new Map<string, ClassEntry>();
      for (const n of names) {
        const existing = classlib.get(n);
        next.set(n, existing ?? buildEntry(n, "classlib"));
      }
      classlib = next;
      rebuild();
    },
    setClasslibEntries(entries) {
      for (const meta of entries) {
        const existing = classlib.get(meta.internalName);
        if (!existing) {
          // Metadata arriving before names — accept it anyway so the
          // ordering guarantee isn't load-bearing.
          classlib.set(
            meta.internalName,
            buildEntry(meta.internalName, "classlib", meta),
          );
        } else {
          classlib.set(
            meta.internalName,
            buildEntry(meta.internalName, "classlib", meta),
          );
        }
      }
      rebuild();
    },
    setUserClassEntries(entries) {
      const next = new Map<string, ClassEntry>();
      for (const meta of entries) {
        next.set(meta.internalName, {
          fqcn: meta.packageName
            ? `${meta.packageName}.${meta.simpleName}`
            : meta.simpleName,
          simpleName: meta.simpleName,
          packageName: meta.packageName,
          source: "user",
          kind: meta.kind,
          modifiers: meta.modifiers,
          extendsSource: meta.extendsSource,
          implementsSource: meta.implementsSource,
          javadoc: meta.javadoc,
        });
      }
      user = next;
      rebuild();
    },
    setUserClassNames(names) {
      const next = new Map<string, ClassEntry>();
      for (const n of names) next.set(n, buildEntry(n, "user"));
      user = next;
      rebuild();
    },
    setFileImports(imports) {
      setFileImportsSignal(imports);
    },
    importsForFile(path) {
      return fileImports()[path] ?? [];
    },
    clearUserClasses() {
      user = new Map();
      setFileImportsSignal({});
      rebuild();
    },
  };
}
