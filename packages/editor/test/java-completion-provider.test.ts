// Integration test for the registered Java completion provider.
// Captures the provider object via a stub monaco and exercises
// provideCompletionItems directly — covers the combined "anticipated
// imports + already-imported + java.lang + user classes" filter plus
// the auto-import additionalTextEdits emission.

import { describe, expect, it } from "vitest";
import { createRoot } from "solid-js";
import { createSymbolStore } from "../src/symbols/store";
import { registerJavaCompletion } from "../src/CodeEditor/javaCompletion";

type Captured = {
  provider: {
    provideCompletionItems: (
      model: unknown,
      position: unknown,
    ) => { suggestions: unknown[] };
  };
};

const stubMonaco = (): [unknown, Captured] => {
  const captured: Captured = {
    provider: { provideCompletionItems: () => ({ suggestions: [] }) },
  };
  const monaco = {
    languages: {
      CompletionItemKind: {
        Class: 1,
        Interface: 2,
        Enum: 3,
        Struct: 4,
        Property: 5,
      },
      registerCompletionItemProvider: (_lang: string, provider: unknown) => {
        captured.provider = provider as Captured["provider"];
        return { dispose: () => {} };
      },
    },
  };
  return [monaco, captured];
};

const stubModel = (uriPath: string, text: string) => ({
  uri: { path: uriPath },
  getValue: () => text,
  getWordUntilPosition: () => ({ startColumn: 1, endColumn: 1 }),
});

const position = { lineNumber: 1, column: 1 };

describe("registerJavaCompletion", () => {
  it("filters to anticipated + java.lang + user classes when no file imports", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({
        classlibNames: [
          "java/util/Scanner",
          "java/util/ArrayList",
          "java/lang/String",
          "java/lang/Math",
          "com/weird/Thing",
        ],
      });
      store.setUserClassEntries([
        {
          internalName: "com/student/Main",
          simpleName: "Main",
          packageName: "com.student",
          kind: "class",
          modifiers: ["public"],
        },
      ]);
      const [monaco, captured] = stubMonaco();
      registerJavaCompletion(monaco as never, store, {
        anticipatedImports: () => ["java.util.Scanner"],
      });

      const result = captured.provider.provideCompletionItems(
        stubModel("Main.java", "public class Main {}\n"),
        position,
      );
      const labels = result.suggestions.map(
        (s) => (s as { detail: string }).detail,
      );
      expect(labels).toContain("java.util.Scanner");
      expect(labels).toContain("java.lang.String");
      expect(labels).toContain("java.lang.Math");
      expect(labels).toContain("com.student.Main");
      expect(labels).not.toContain("java.util.ArrayList");
      expect(labels).not.toContain("com.weird.Thing");
      dispose();
    });
  });

  it("adds additionalTextEdits for anticipated pick when not already imported", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({
        classlibNames: ["java/util/Scanner"],
      });
      const [monaco, captured] = stubMonaco();
      registerJavaCompletion(monaco as never, store, {
        anticipatedImports: () => ["java.util.Scanner"],
      });

      const result = captured.provider.provideCompletionItems(
        stubModel("Main.java", "public class Main {}\n"),
        position,
      );
      const scanner = result.suggestions.find(
        (s) => (s as { detail: string }).detail === "java.util.Scanner",
      ) as { additionalTextEdits?: readonly { text: string }[] };
      expect(scanner.additionalTextEdits).toHaveLength(1);
      expect(scanner.additionalTextEdits![0].text).toBe(
        "import java.util.Scanner;\n",
      );
      dispose();
    });
  });

  it("suppresses additionalTextEdits when FQCN already imported", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({
        classlibNames: ["java/util/Scanner"],
      });
      store.setFileImports({ "Main.java": ["java.util.Scanner"] });
      const [monaco, captured] = stubMonaco();
      registerJavaCompletion(monaco as never, store, {
        anticipatedImports: () => ["java.util.Scanner"],
      });

      const result = captured.provider.provideCompletionItems(
        stubModel(
          "Main.java",
          "import java.util.Scanner;\n\npublic class Main {}\n",
        ),
        position,
      );
      const scanner = result.suggestions.find(
        (s) => (s as { detail: string }).detail === "java.util.Scanner",
      ) as { additionalTextEdits?: unknown };
      expect(scanner.additionalTextEdits).toBeUndefined();
    });
  });

  it("file imports unlock non-anticipated classes", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({
        classlibNames: ["java/util/ArrayList"],
      });
      store.setFileImports({ "Main.java": ["java.util.ArrayList"] });
      const [monaco, captured] = stubMonaco();
      registerJavaCompletion(monaco as never, store, {
        anticipatedImports: () => [],
      });

      const result = captured.provider.provideCompletionItems(
        stubModel(
          "Main.java",
          "import java.util.ArrayList;\n\npublic class Main {}\n",
        ),
        position,
      );
      const details = result.suggestions.map(
        (s) => (s as { detail: string }).detail,
      );
      expect(details).toContain("java.util.ArrayList");
      dispose();
    });
  });

  it("no additionalTextEdits for java.lang.* picks", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({ classlibNames: ["java/lang/Math"] });
      const [monaco, captured] = stubMonaco();
      registerJavaCompletion(monaco as never, store, {
        anticipatedImports: () => [],
      });

      const result = captured.provider.provideCompletionItems(
        stubModel("Main.java", "public class Main {}\n"),
        position,
      );
      const math = result.suggestions.find(
        (s) => (s as { detail: string }).detail === "java.lang.Math",
      ) as { additionalTextEdits?: unknown };
      expect(math).toBeDefined();
      expect(math.additionalTextEdits).toBeUndefined();
      dispose();
    });
  });

  it("wildcard file import makes whole package visible", () => {
    createRoot((dispose) => {
      const store = createSymbolStore({
        classlibNames: [
          "java/util/Scanner",
          "java/util/ArrayList",
          "java/io/IOException",
        ],
      });
      store.setFileImports({ "Main.java": ["java.util.*"] });
      const [monaco, captured] = stubMonaco();
      registerJavaCompletion(monaco as never, store, {
        anticipatedImports: () => [],
      });

      const result = captured.provider.provideCompletionItems(
        stubModel(
          "Main.java",
          "import java.util.*;\n\npublic class Main {}\n",
        ),
        position,
      );
      const details = result.suggestions.map(
        (s) => (s as { detail: string }).detail,
      );
      expect(details).toContain("java.util.Scanner");
      expect(details).toContain("java.util.ArrayList");
      expect(details).not.toContain("java.io.IOException");
      dispose();
    });
  });
});
