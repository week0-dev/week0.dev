import { describe, expect, it } from "vitest";
import { buildAutoImportEdit } from "../src/CodeEditor/javaImports";

describe("buildAutoImportEdit", () => {
  it("java.lang.String → undefined (implicit)", () => {
    expect(
      buildAutoImportEdit({
        fqcn: "java.lang.String",
        fileImports: [],
        modelText: "public class Main {}\n",
      }),
    ).toBeUndefined();
  });

  it("already-imported FQCN → undefined", () => {
    expect(
      buildAutoImportEdit({
        fqcn: "java.util.Scanner",
        fileImports: ["java.util.Scanner"],
        modelText: "import java.util.Scanner;\npublic class Main {}\n",
      }),
    ).toBeUndefined();
  });

  it("FQCN covered by wildcard → undefined", () => {
    expect(
      buildAutoImportEdit({
        fqcn: "java.util.Scanner",
        fileImports: ["java.util.*"],
        modelText: "import java.util.*;\npublic class Main {}\n",
      }),
    ).toBeUndefined();
  });

  it("new FQCN with existing imports → appends after last import", () => {
    const edit = buildAutoImportEdit({
      fqcn: "java.util.List",
      fileImports: ["java.util.Scanner"],
      modelText: "import java.util.Scanner;\n\npublic class Main {}\n",
    });
    expect(edit).toEqual({
      range: {
        startLineNumber: 2,
        startColumn: 1,
        endLineNumber: 2,
        endColumn: 1,
      },
      text: "import java.util.List;\n",
    });
  });

  it("new FQCN with package but no imports → leading blank + insert", () => {
    const edit = buildAutoImportEdit({
      fqcn: "java.util.Scanner",
      fileImports: [],
      modelText: "package com.student;\n\npublic class Main {}\n",
    });
    expect(edit).toEqual({
      range: {
        startLineNumber: 2,
        startColumn: 1,
        endLineNumber: 2,
        endColumn: 1,
      },
      text: "\nimport java.util.Scanner;\n",
    });
  });

  it("new FQCN with no package, no imports → line 1", () => {
    const edit = buildAutoImportEdit({
      fqcn: "java.util.Scanner",
      fileImports: [],
      modelText: "public class Main {}\n",
    });
    expect(edit).toEqual({
      range: {
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: 1,
        endColumn: 1,
      },
      text: "import java.util.Scanner;\n",
    });
  });
});
