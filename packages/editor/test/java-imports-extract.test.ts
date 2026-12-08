import { describe, expect, it } from "vitest";
import { extractImports } from "../src/CodeEditor/javaImports";

describe("extractImports", () => {
  it("no imports → []", () => {
    expect(extractImports("public class Main {}\n")).toEqual([]);
  });

  it("single import", () => {
    expect(extractImports("import java.util.Scanner;\n")).toEqual([
      "java.util.Scanner",
    ]);
  });

  it("multiple imports preserved in order", () => {
    const src = "import java.util.Scanner;\nimport java.util.List;\n";
    expect(extractImports(src)).toEqual([
      "java.util.Scanner",
      "java.util.List",
    ]);
  });

  it("static imports filtered out", () => {
    const src =
      "import java.util.Scanner;\nimport static java.lang.Math.PI;\nimport java.util.List;\n";
    expect(extractImports(src)).toEqual([
      "java.util.Scanner",
      "java.util.List",
    ]);
  });

  it("wildcard imports preserved as package.*", () => {
    const src = "import java.util.*;\nimport java.io.IOException;\n";
    expect(extractImports(src)).toEqual(["java.util.*", "java.io.IOException"]);
  });

  it("leading whitespace tolerated", () => {
    expect(extractImports("    import java.util.Scanner;\n")).toEqual([
      "java.util.Scanner",
    ]);
  });

  it("line beginning with '// import …' is ignored", () => {
    const src = "// import java.util.Scanner;\nimport java.util.List;\n";
    expect(extractImports(src)).toEqual(["java.util.List"]);
  });
});
