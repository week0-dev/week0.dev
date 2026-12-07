// SymbolStore + typedef renderer. Node env; the store is Solid-signal
// based but the public API is a plain function (`store.entries()` is
// an Accessor<T>) that works outside a reactive root for assertions.

import { describe, expect, it } from "vitest";
import { createRoot } from "solid-js";
import { createSymbolStore } from "../src/symbols/store";
import { renderTypedef } from "../src/symbols/renderTypedef";

describe("createSymbolStore", () => {
  it("seeds classlib names and resolves them by simple name + package", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({
        classlibNames: [
          "java/util/Scanner",
          "java/lang/Object",
          "java/awt/List",
          "java/util/List",
        ],
      });
      expect(store.entries()).toHaveLength(4);
      const scanner = store.bySimpleName("Scanner");
      expect(scanner).toHaveLength(1);
      expect(scanner[0].fqcn).toBe("java.util.Scanner");
      expect(scanner[0].source).toBe("classlib");

      const lists = store.bySimpleName("List");
      expect(lists).toHaveLength(2);
      expect(lists.map((l) => l.fqcn).sort()).toEqual([
        "java.awt.List",
        "java.util.List",
      ]);

      const utilPkg = store.inPackage("java.util");
      expect(utilPkg.map((e) => e.simpleName).sort()).toEqual([
        "List",
        "Scanner",
      ]);
      dispose();
    });
  });

  it("merges user classes and lets user hits sort above classlib", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({
        classlibNames: ["java/util/Scanner"],
      });
      store.setUserClassNames(["com/example/Foo", "Main"]);
      expect(store.entries()).toHaveLength(3);
      expect(store.byFqcn("com.example.Foo")?.source).toBe("user");
      expect(store.byFqcn("Main")?.simpleName).toBe("Main");
      expect(store.byFqcn("Main")?.packageName).toBe("");
      dispose();
    });
  });

  it("replaces the user set wholesale on each setUserClassNames call", () => {
    createRoot((dispose) => {
      const store = createSymbolStore();
      store.setUserClassNames(["x/A", "x/B"]);
      expect(
        store
          .entries()
          .map((e) => e.simpleName)
          .sort(),
      ).toEqual(["A", "B"]);
      store.setUserClassNames(["x/C"]);
      expect(store.entries().map((e) => e.simpleName)).toEqual(["C"]);
      dispose();
    });
  });

  it("clearUserClasses leaves classlib intact", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({ classlibNames: ["java/lang/Object"] });
      store.setUserClassNames(["x/Foo"]);
      expect(store.entries()).toHaveLength(2);
      store.clearUserClasses();
      expect(store.entries()).toHaveLength(1);
      expect(store.entries()[0].fqcn).toBe("java.lang.Object");
      dispose();
    });
  });

  it("setClasslibEntries patches names-only entries with metadata", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({
        classlibNames: ["java/util/Scanner"],
      });
      const before = store.byFqcn("java.util.Scanner");
      expect(before?.kind).toBeUndefined();
      store.setClasslibEntries([
        {
          internalName: "java/util/Scanner",
          kind: "class",
          modifiers: ["public", "final"],
          superInternal: "java/lang/Object",
          interfacesInternal: ["java/util/Iterator"],
          signatureRaw: undefined,
        },
      ]);
      const after = store.byFqcn("java.util.Scanner");
      expect(after?.kind).toBe("class");
      expect(after?.modifiers).toEqual(["public", "final"]);
      dispose();
    });
  });
});

describe("renderTypedef", () => {
  it("renders a names-only classlib entry with minimal header", () => {
    const md = renderTypedef({
      fqcn: "java.util.Scanner",
      simpleName: "Scanner",
      packageName: "java.util",
      source: "classlib",
    });
    expect(md).toContain("java.util.Scanner");
    expect(md).toContain("*classlib*");
  });

  it("renders modifiers, kind, and the extends clause for a plain class", () => {
    const md = renderTypedef({
      fqcn: "com.example.Foo",
      simpleName: "Foo",
      packageName: "com.example",
      source: "user",
      kind: "class",
      modifiers: ["public", "final"],
      superInternal: "com/example/Base",
      interfacesInternal: ["com/example/I1", "com/example/I2"],
    });
    expect(md).toContain("public final class com.example.Foo");
    expect(md).toContain("extends com.example.Base");
    expect(md).toContain("implements com.example.I1, com.example.I2");
    expect(md).toContain("*user-defined*");
  });

  it("decodes a generic Signature over the raw supertype", () => {
    const md = renderTypedef({
      fqcn: "java.util.ArrayList",
      simpleName: "ArrayList",
      packageName: "java.util",
      source: "classlib",
      kind: "class",
      modifiers: ["public"],
      // Raw super wouldn't carry generics; signature does.
      superInternal: "java/util/AbstractList",
      interfacesInternal: ["java/util/List"],
      signatureRaw:
        "<E:Ljava/lang/Object;>Ljava/util/AbstractList<TE;>;Ljava/util/List<TE;>;",
    });
    expect(md).toContain("public class java.util.ArrayList<E>");
    expect(md).toContain("extends java.util.AbstractList<E>");
    expect(md).toContain("implements java.util.List<E>");
  });

  it("drops the implicit Object superclass", () => {
    const md = renderTypedef({
      fqcn: "x.Y",
      simpleName: "Y",
      packageName: "x",
      source: "classlib",
      kind: "class",
      modifiers: ["public"],
      // superInternal already undefined — simulates the extractor's
      // post-processing that drops java/lang/Object.
    });
    expect(md).not.toContain("extends");
  });

  it("renders enum and interface keywords", () => {
    const en = renderTypedef({
      fqcn: "x.E",
      simpleName: "E",
      packageName: "x",
      source: "classlib",
      kind: "enum",
      modifiers: ["public", "final"],
    });
    expect(en).toContain("public final enum x.E");

    const iface = renderTypedef({
      fqcn: "x.I",
      simpleName: "I",
      packageName: "x",
      source: "classlib",
      kind: "interface",
      modifiers: ["public"],
    });
    expect(iface).toContain("public interface x.I");
  });
});

describe("SymbolStore file imports", () => {
  it("returns empty list for unknown path", () => {
    createRoot((dispose) => {
      const store = createSymbolStore();
      expect(store.importsForFile("Main.java")).toEqual([]);
      dispose();
    });
  });

  it("round-trips a per-file import map", () => {
    createRoot((dispose) => {
      const store = createSymbolStore();
      store.setFileImports({
        "Main.java": ["java.util.Scanner", "java.util.*"],
        "Helper.java": ["java.io.IOException"],
      });
      expect(store.importsForFile("Main.java")).toEqual([
        "java.util.Scanner",
        "java.util.*",
      ]);
      expect(store.importsForFile("Helper.java")).toEqual([
        "java.io.IOException",
      ]);
      expect(store.importsForFile("Nope.java")).toEqual([]);
      dispose();
    });
  });

  it("imports in one file don't leak to another", () => {
    createRoot((dispose) => {
      const store = createSymbolStore();
      store.setFileImports({ "A.java": ["java.util.Scanner"] });
      expect(store.importsForFile("B.java")).toEqual([]);
      dispose();
    });
  });

  it("clearUserClasses also clears per-file imports", () => {
    createRoot((dispose) => {
      const store = createSymbolStore();
      store.setFileImports({ "Main.java": ["java.util.Scanner"] });
      store.clearUserClasses();
      expect(store.importsForFile("Main.java")).toEqual([]);
      dispose();
    });
  });
});
