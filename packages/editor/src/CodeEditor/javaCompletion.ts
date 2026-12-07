// Monaco completion provider for the `java` language. Filters classes
// to a visible set (anticipated imports + already-imported + java.lang
// + user-defined) and emits `additionalTextEdits` so picking a class
// also inserts its `import …;` at the top of the file.
//
// Filter + edit logic lives in `./javaImports` as pure helpers for
// node-mode unit tests. This file is the Monaco adapter.

import type * as monacoEditor from "monaco-editor";
import type { SymbolStore, ClassEntry } from "../symbols/store";
import { renderTypedef } from "../symbols/renderTypedef";
import { buildVisibleFqcnSet, buildAutoImportEdit } from "./javaImports";

export type JavaCompletionOptions = {
  /** Reactive accessor for the lesson-declared anticipated imports.
   *  Called on every completion request so prop updates take effect
   *  without re-registering. Empty array when no list is configured. */
  anticipatedImports?: () => readonly string[];
};

function kindToMonacoKind(
  entry: ClassEntry,
  monaco: typeof monacoEditor,
): monacoEditor.languages.CompletionItemKind {
  switch (entry.kind) {
    case "interface":
      return monaco.languages.CompletionItemKind.Interface;
    case "enum":
      return monaco.languages.CompletionItemKind.Enum;
    case "record":
      return monaco.languages.CompletionItemKind.Struct;
    case "annotation":
      return monaco.languages.CompletionItemKind.Property;
    default:
      return monaco.languages.CompletionItemKind.Class;
  }
}

export function registerJavaCompletion(
  monaco: typeof monacoEditor,
  store: SymbolStore,
  options: JavaCompletionOptions = {},
): monacoEditor.IDisposable {
  let firstInvocation = true;
  return monaco.languages.registerCompletionItemProvider("java", {
    triggerCharacters: ["."],
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const range: monacoEditor.IRange = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const entries = store.entries();
      const fileImports = store.importsForFile(model.uri.path);
      const anticipated = options.anticipatedImports?.() ?? [];
      const userClassFqcns = entries
        .filter((e) => e.source === "user")
        .map((e) => e.fqcn);
      const allFqcns = entries.map((e) => e.fqcn);
      const visible = buildVisibleFqcnSet({
        anticipatedImports: anticipated,
        fileImports,
        userClassFqcns,
        allFqcns,
      });

      if (firstInvocation) {
        firstInvocation = false;
        console.log("[javaCompletion] first invocation", {
          entries: entries.length,
          anticipated: anticipated.length,
          fileImports: fileImports.length,
          userClasses: userClassFqcns.length,
          visible: visible.size,
          uri: model.uri.path,
        });
      }

      const modelText = model.getValue();
      const suggestions: monacoEditor.languages.CompletionItem[] = [];
      for (const entry of entries) {
        if (!visible.has(entry.fqcn)) continue;
        const edit = buildAutoImportEdit({
          fqcn: entry.fqcn,
          fileImports,
          modelText,
        });
        const additionalTextEdits = edit
          ? [{ range: edit.range, text: edit.text }]
          : undefined;
        suggestions.push({
          label: entry.simpleName,
          kind: kindToMonacoKind(entry, monaco),
          detail: entry.fqcn,
          documentation: { value: renderTypedef(entry) },
          insertText: entry.simpleName,
          sortText:
            entry.source === "user"
              ? `0${entry.simpleName}`
              : `1${entry.simpleName}`,
          range,
          additionalTextEdits,
        });
      }
      return { suggestions };
    },
  });
}
