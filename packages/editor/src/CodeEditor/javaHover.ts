// Monaco hover provider for the `java` language. On hover over an
// identifier, show the typedef block for every class whose simple
// name matches. Multiple matches (e.g. `List` in `java.util.List`
// and `java.awt.List`) get rendered as separate markdown blocks.

import type * as monacoEditor from "monaco-editor";
import type { SymbolStore } from "../symbols/store";
import { renderTypedef } from "../symbols/renderTypedef";

export function registerJavaHover(
  monaco: typeof monacoEditor,
  store: SymbolStore,
): monacoEditor.IDisposable {
  return monaco.languages.registerHoverProvider("java", {
    provideHover(model, position) {
      const word = model.getWordAtPosition(position);
      if (!word) return null;
      const matches = store.bySimpleName(word.word);
      if (matches.length === 0) return null;
      const range: monacoEditor.IRange = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      return {
        range,
        contents: matches.map((entry) => ({ value: renderTypedef(entry) })),
      };
    },
  });
}
