import { describe, expect, it } from "vitest";
import { computeImportInsertion } from "../src/CodeEditor/javaImports";

describe("computeImportInsertion", () => {
  it("empty file → line 1, no leading blank", () => {
    expect(computeImportInsertion("")).toEqual({
      line: 1,
      needsLeadingBlank: false,
    });
  });

  it("package only → line 2 with leading blank", () => {
    expect(computeImportInsertion("package com.x;\n")).toEqual({
      line: 2,
      needsLeadingBlank: true,
    });
  });

  it("imports only → line after last import", () => {
    const src = "import java.util.Scanner;\nimport java.util.List;\n";
    expect(computeImportInsertion(src)).toEqual({
      line: 3,
      needsLeadingBlank: false,
    });
  });

  it("package + imports → line after last import", () => {
    const src =
      "package com.x;\n\nimport java.util.Scanner;\n\npublic class Main {}\n";
    expect(computeImportInsertion(src)).toEqual({
      line: 4,
      needsLeadingBlank: false,
    });
  });

  it("imports then blank lines → line immediately after last import", () => {
    const src = "import java.util.Scanner;\n\n\npublic class Main {}\n";
    expect(computeImportInsertion(src)).toEqual({
      line: 2,
      needsLeadingBlank: false,
    });
  });

  it("no package, no imports, class body present → line 1", () => {
    const src = "public class Main {}\n";
    expect(computeImportInsertion(src)).toEqual({
      line: 1,
      needsLeadingBlank: false,
    });
  });

  it("CRLF line endings", () => {
    const src = "package com.x;\r\nimport java.util.Scanner;\r\n";
    expect(computeImportInsertion(src)).toEqual({
      line: 3,
      needsLeadingBlank: false,
    });
  });
});
