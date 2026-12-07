// Generic signature decoder (JVMS §4.7.9.1, class-level subset).

import { describe, expect, it } from "vitest";
import {
  decodeClassSignature,
  renderJavaType,
  renderTypeArg,
  renderTypeParameter,
} from "../src/core/classlib/signatures";

describe("decodeClassSignature", () => {
  it("decodes a plain generic class with one type parameter and interface", () => {
    // Signature of ArrayList<E>: <E:Ljava/lang/Object;>Ljava/util/AbstractList<TE;>;Ljava/util/List<TE;>;Ljava/util/RandomAccess;...
    const sig =
      "<E:Ljava/lang/Object;>Ljava/util/AbstractList<TE;>;Ljava/util/List<TE;>;";
    const d = decodeClassSignature(sig);
    expect(d).not.toBeNull();
    if (!d) return;
    expect(d.typeParameters).toHaveLength(1);
    expect(d.typeParameters[0].name).toBe("E");
    // java.lang.Object bound is implicit — kept on the raw type, dropped
    // only at render time.
    expect(d.typeParameters[0].bounds).toHaveLength(1);
    expect(d.superclass?.kind).toBe("class");
    if (d.superclass?.kind === "class") {
      expect(d.superclass.internalName).toBe("java/util/AbstractList");
    }
    expect(d.superinterfaces).toHaveLength(1);
  });

  it("decodes a bounded type parameter", () => {
    // <T extends Comparable<T>> class ...
    const sig = "<T::Ljava/lang/Comparable<TT;>;>Ljava/lang/Object;";
    const d = decodeClassSignature(sig);
    if (!d) throw new Error("expected parse to succeed");
    expect(d.typeParameters[0].name).toBe("T");
    expect(renderTypeParameter(d.typeParameters[0])).toBe(
      "T extends java.lang.Comparable<T>",
    );
  });

  it("decodes wildcards and bounded wildcards", () => {
    const sig = "Ljava/util/Map<Ljava/lang/String;+Ljava/util/List<*>;>;";
    const d = decodeClassSignature(sig);
    if (!d) throw new Error("expected parse");
    expect(d.superclass?.kind).toBe("class");
    if (d.superclass?.kind !== "class") return;
    expect(d.superclass.args).toHaveLength(2);
    expect(d.superclass.args[0]).toMatchObject({ kind: "type" });
    expect(d.superclass.args[1]).toMatchObject({ kind: "bounded", bound: "+" });
  });

  it("decodes inner-class suffix into $-joined internal name", () => {
    const sig = "Ljava/util/Map<Ljava/lang/String;Ljava/lang/Integer;>.Entry;";
    const d = decodeClassSignature(sig);
    if (!d) throw new Error("expected parse");
    expect(d.superclass?.kind).toBe("class");
    if (d.superclass?.kind !== "class") return;
    expect(d.superclass.internalName).toBe("java/util/Map$Entry");
  });

  it("renders a typedef-like header for ArrayList", () => {
    const sig =
      "<E:Ljava/lang/Object;>Ljava/util/AbstractList<TE;>;Ljava/util/List<TE;>;Ljava/util/RandomAccess;";
    const d = decodeClassSignature(sig);
    if (!d) throw new Error("expected parse");
    const params = `<${d.typeParameters.map(renderTypeParameter).join(", ")}>`;
    const extendsClause = d.superclass
      ? ` extends ${renderJavaType(d.superclass)}`
      : "";
    const implementsClause =
      d.superinterfaces.length > 0
        ? ` implements ${d.superinterfaces.map(renderJavaType).join(", ")}`
        : "";
    expect(`${params}${extendsClause}${implementsClause}`).toBe(
      "<E> extends java.util.AbstractList<E> implements java.util.List<E>, java.util.RandomAccess",
    );
  });

  it("returns null on malformed input instead of throwing", () => {
    expect(decodeClassSignature("not a signature")).toBeNull();
    expect(decodeClassSignature("Ljava/lang/String")).toBeNull(); // missing ';'
  });

  it("renderTypeArg handles all four shapes", () => {
    expect(renderTypeArg({ kind: "wildcard" })).toBe("?");
    expect(
      renderTypeArg({
        kind: "type",
        type: { kind: "class", internalName: "java/lang/String", args: [] },
      }),
    ).toBe("java.lang.String");
    expect(
      renderTypeArg({
        kind: "bounded",
        bound: "+",
        type: { kind: "variable", name: "T" },
      }),
    ).toBe("? extends T");
    expect(
      renderTypeArg({
        kind: "bounded",
        bound: "-",
        type: { kind: "class", internalName: "java/lang/Object", args: [] },
      }),
    ).toBe("? super java.lang.Object");
  });
});
