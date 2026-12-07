// Monaco completion provider for the `java` language. Pulls every
// known class from the SymbolStore and surfaces it as a Class / Enum /
// Interface / Struct completion item depending on `kind`.
//
// v1 scope:
// - identifier-position completion only (no member completion on `.`)
// - no auto-import (inserts the simple name; student writes the
//   import themselves)
// - documentation markdown shared with the hover provider

import type * as monacoEditor from "monaco-editor";
import type { SymbolStore, ClassEntry } from "../symbols/store";
import { renderTypedef } from "../symbols/renderTypedef";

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
): monacoEditor.IDisposable {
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
      const suggestions: monacoEditor.languages.CompletionItem[] = entries.map(
        (entry) => ({
          label: entry.simpleName,
          kind: kindToMonacoKind(entry, monaco),
          detail: entry.fqcn,
          // `documentation` renders in the dropdown's expanded docs
          // panel — opens on Ctrl+Space with the dropdown visible,
          // or whenever the user's `editor.suggest.showDocumentation`
          // is on.
          documentation: { value: renderTypedef(entry) },
          insertText: entry.simpleName,
          // User-authored classes sort above same-prefix classlib hits.
          sortText:
            entry.source === "user"
              ? `0${entry.simpleName}`
              : `1${entry.simpleName}`,
          range,
        }),
      );
      return { suggestions };
    },
  });
}
