// Live preview of the working palette. Shows a chrome strip, a
// diagnostic row, and - the proof of modularity - a tiny Monaco editor
// instance seeded with Java code and re-themed on every palette change.
//
// Monaco is lazy-loaded: SSR skips it entirely; the client mounts via
// a dynamic import after the pane renders, so first paint doesn't stall
// on Monaco's bundle. If the module fails to load, the preview still
// renders the chrome strip and diagnostic chips - the Java editor is
// nice-to-have, not critical to the builder loop.

import {
  createEffect,
  createSignal,
  onCleanup,
  Show,
  type JSX,
} from "solid-js";
import type { Palette } from "../types";
import { buildMonacoTheme } from "../emitters/monaco";
import type { MetaFieldsValue } from "./MetaFields";

const JAVA_SAMPLE = `// Live preview - adjust any role on the right and the colors
// update here in real time.
public class Greeter {
    private String name;

    public Greeter(String name) {
        this.name = name;
    }

    public String greet() {
        return "Hello, " + name + "!";
    }

    public static void main(String[] args) {
        Greeter g = new Greeter("robot");
        System.out.println(g.greet());
    }
}
`;

const PREVIEW_THEME_ID = "__builder-preview__";

export type BuilderPreviewProps = {
  palette: Palette;
  meta: MetaFieldsValue;
};

export function BuilderPreview(props: BuilderPreviewProps): JSX.Element {
  let container: HTMLDivElement | undefined;
  const [monacoReady, setMonacoReady] = createSignal(false);
  const [monacoFailed, setMonacoFailed] = createSignal(false);

  type MonacoModule = typeof import("monaco-editor");
  type EditorInstance = ReturnType<MonacoModule["editor"]["create"]>;
  let monaco: MonacoModule | null = null;
  let editor: EditorInstance | null = null;

  createEffect(() => {
    if (typeof window === "undefined" || !container) return;
    if (monaco || monacoFailed()) return;

    // One-time dynamic import. Vite handles the chunk; the themes
    // package declares monaco-editor as a peer dep.
    import("monaco-editor")
      .then((m) => {
        monaco = m;
        m.editor.defineTheme(PREVIEW_THEME_ID, {
          ...buildMonacoTheme({
            meta: {
              id: PREVIEW_THEME_ID,
              name: props.meta.name,
              kind: props.meta.kind,
              monacoBase: props.meta.monacoBase,
              source: "custom",
            },
            palette: props.palette,
          }),
        });
        editor = m.editor.create(container!, {
          value: JAVA_SAMPLE,
          language: "java",
          theme: PREVIEW_THEME_ID,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          fontSize: 12,
          readOnly: true,
          lineNumbers: "off",
          folding: false,
          glyphMargin: false,
        });
        setMonacoReady(true);
      })
      .catch(() => setMonacoFailed(true));
  });

  // Reapply theme whenever palette or kind changes.
  createEffect(() => {
    if (!monaco || !editor) return;
    monaco.editor.defineTheme(PREVIEW_THEME_ID, {
      ...buildMonacoTheme({
        meta: {
          id: PREVIEW_THEME_ID,
          name: props.meta.name,
          kind: props.meta.kind,
          monacoBase: props.meta.monacoBase,
          source: "custom",
        },
        palette: props.palette,
      }),
    });
    monaco.editor.setTheme(PREVIEW_THEME_ID);
  });

  onCleanup(() => {
    editor?.dispose();
    editor = null;
    monaco = null;
  });

  const p = () => props.palette;

  return (
    <div
      class="flex flex-col gap-3 rounded border p-4"
      style={{
        "background-color": p()["app.background"],
        "border-color": p()["app.border"],
        color: p()["app.foreground"],
      }}
      data-testid="builder-preview"
    >
      <div
        class="flex items-center justify-between rounded border px-3 py-2 text-sm"
        style={{
          "background-color": p()["app.backgroundOffset"],
          "border-color": p()["app.border"],
        }}
      >
        <span class="font-semibold">{props.meta.name || "Untitled"}</span>
        <span
          class="text-xs uppercase tracking-wide"
          style={{ color: p()["app.foregroundMuted"] }}
        >
          {props.meta.kind}
        </span>
      </div>

      <div
        ref={(el) => (container = el)}
        class="h-48 overflow-hidden rounded border"
        style={{
          "background-color": p()["editor.background"],
          "border-color": p()["app.border"],
        }}
        data-testid="builder-preview-editor"
      />

      <Show when={!monacoReady() && !monacoFailed()}>
        <p class="text-xs" style={{ color: p()["app.foregroundMuted"] }}>
          Loading editor…
        </p>
      </Show>
      <Show when={monacoFailed()}>
        <p
          class="text-xs"
          style={{ color: p()["diagnostic.warningForeground"] }}
        >
          Editor preview unavailable - chrome preview still updates below.
        </p>
      </Show>

      <div class="flex items-center gap-4 text-xs">
        <span style={{ color: p()["diagnostic.errorForeground"] }}>
          ● error diagnostic
        </span>
        <span style={{ color: p()["diagnostic.warningForeground"] }}>
          ● warning
        </span>
        <span style={{ color: p()["diagnostic.infoForeground"] }}>● info</span>
      </div>
    </div>
  );
}
