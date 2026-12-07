// Translate teavm `Diagnostic[]` into Monaco model markers so compile
// errors show as red underlines in the gutter + inline. Shared across
// every Java model: diagnostics carry their own `fileName`, so we
// group and set markers per-model.
//
// Owner tag `"week0-javac"` — lets Monaco track which provider owns
// which markers, so a future `week0-parser` (tree-sitter error nodes)
// can coexist without clobbering compile errors.

import type * as monacoEditor from "monaco-editor";
import { createEffect, onCleanup, type Accessor } from "solid-js";
import type { Diagnostic } from "@week0/execution";

const OWNER = "week0-javac";

/** Bind a reactive `diagnostics` accessor to Monaco's marker system.
 *  Returns no handle — the effect + cleanup wire themselves up via
 *  the surrounding Solid root. Call from inside a `createRoot` /
 *  component body. */
export function bindJavaDiagnostics(
  monaco: typeof monacoEditor,
  diagnostics: Accessor<readonly Diagnostic[]>,
): void {
  // Track which models we touched so we can clear them when they
  // drop out of the current diagnostic set (e.g. student fixes the
  // error on Helper.java — marker should disappear, not persist).
  const touchedUris = new Set<string>();

  createEffect(() => {
    const diags = diagnostics();
    const byFile = new Map<string, Diagnostic[]>();
    for (const d of diags) {
      const existing = byFile.get(d.fileName);
      if (existing) existing.push(d);
      else byFile.set(d.fileName, [d]);
    }

    // Clear markers on models that were touched last tick but have
    // no diagnostics this tick.
    for (const uriStr of touchedUris) {
      if (!byFile.has(uriStr)) {
        const model = monaco.editor.getModel(monaco.Uri.file(uriStr));
        if (model) monaco.editor.setModelMarkers(model, OWNER, []);
      }
    }
    touchedUris.clear();

    for (const [fileName, fileDiags] of byFile) {
      const model = monaco.editor.getModel(monaco.Uri.file(fileName));
      if (!model) continue; // file not yet opened in Monaco — skip
      touchedUris.add(fileName);
      const markers: monacoEditor.editor.IMarkerData[] = fileDiags.map((d) => {
        const startColumn = Math.max(1, d.columnNumber ?? 1);
        // Try to mark the identifier under the error position for a
        // tight underline — falls back to a single-char underline if
        // the column points at whitespace.
        const word = model.getWordAtPosition({
          lineNumber: d.lineNumber,
          column: startColumn,
        });
        const endColumn = word ? word.endColumn : startColumn + 1;
        return {
          severity: severityFor(monaco, d.severity),
          message: d.message,
          source: "javac",
          startLineNumber: d.lineNumber,
          startColumn,
          endLineNumber: d.lineNumber,
          endColumn,
        };
      });
      monaco.editor.setModelMarkers(model, OWNER, markers);
    }
  });

  onCleanup(() => {
    for (const uriStr of touchedUris) {
      const model = monaco.editor.getModel(monaco.Uri.file(uriStr));
      if (model) monaco.editor.setModelMarkers(model, OWNER, []);
    }
  });
}

function severityFor(
  monaco: typeof monacoEditor,
  sev: Diagnostic["severity"],
): monacoEditor.MarkerSeverity {
  switch (sev) {
    case "error":
      return monaco.MarkerSeverity.Error;
    case "warning":
      return monaco.MarkerSeverity.Warning;
    default:
      return monaco.MarkerSeverity.Info;
  }
}
