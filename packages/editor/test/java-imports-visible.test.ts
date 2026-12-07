import { describe, expect, it } from "vitest";
import { buildVisibleFqcnSet } from "../src/CodeEditor/javaImports";

const CLASSLIB = [
  "java.lang.String",
  "java.lang.Math",
  "java.lang.Object",
  "java.util.Scanner",
  "java.util.List",
  "java.util.ArrayList",
  "java.io.IOException",
  "com.weird.Thing",
];

describe("buildVisibleFqcnSet", () => {
  it("anticipated + implicit java.lang + nothing else", () => {
    const set = buildVisibleFqcnSet({
      anticipatedImports: ["java.util.Scanner"],
      fileImports: [],
      userClassFqcns: [],
      allFqcns: CLASSLIB,
    });
    expect(set.has("java.util.Scanner")).toBe(true);
    expect(set.has("java.lang.String")).toBe(true);
    expect(set.has("java.lang.Math")).toBe(true);
    expect(set.has("java.util.ArrayList")).toBe(false);
    expect(set.has("com.weird.Thing")).toBe(false);
  });

  it("anticipated + file imports both present, deduped", () => {
    const set = buildVisibleFqcnSet({
      anticipatedImports: ["java.util.Scanner"],
      fileImports: ["java.io.IOException", "java.util.Scanner"],
      userClassFqcns: [],
      allFqcns: CLASSLIB,
    });
    expect(set.has("java.util.Scanner")).toBe(true);
    expect(set.has("java.io.IOException")).toBe(true);
    expect(set.has("java.util.ArrayList")).toBe(false);
  });

  it("wildcard file import pulls in whole package from allFqcns", () => {
    const set = buildVisibleFqcnSet({
      anticipatedImports: [],
      fileImports: ["java.util.*"],
      userClassFqcns: [],
      allFqcns: CLASSLIB,
    });
    expect(set.has("java.util.Scanner")).toBe(true);
    expect(set.has("java.util.List")).toBe(true);
    expect(set.has("java.util.ArrayList")).toBe(true);
    expect(set.has("java.io.IOException")).toBe(false);
    expect(set.has("com.weird.Thing")).toBe(false);
  });

  it("user classes always visible regardless of anticipated list", () => {
    const set = buildVisibleFqcnSet({
      anticipatedImports: [],
      fileImports: [],
      userClassFqcns: ["com.student.Main", "com.student.Helper"],
      allFqcns: CLASSLIB,
    });
    expect(set.has("com.student.Main")).toBe(true);
    expect(set.has("com.student.Helper")).toBe(true);
  });

  it("no anticipated + no imports + no user → only java.lang visible", () => {
    const set = buildVisibleFqcnSet({
      anticipatedImports: [],
      fileImports: [],
      userClassFqcns: [],
      allFqcns: CLASSLIB,
    });
    expect(set.has("java.lang.String")).toBe(true);
    expect(set.has("java.lang.Math")).toBe(true);
    expect(set.has("java.util.Scanner")).toBe(false);
    expect(set.has("com.weird.Thing")).toBe(false);
  });
});
