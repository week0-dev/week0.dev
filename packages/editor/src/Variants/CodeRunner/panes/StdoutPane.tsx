import Anser from "anser";
import { Show, createMemo } from "solid-js";
import { useCodeRunner } from "../code-runner-store";

export function StdoutPane() {
  const store = useCodeRunner();
  // Anser handles the full SGR set (colors, bold, dim, underline, …)
  // + 256/truecolor. `use_classes: true` emits class names
  // (`ansi-red-fg`, `ansi-bold`, …) mapped to palette roles in
  // `web/src/styles.css`, so colors track the active theme instead of
  // baking in anser's hex defaults. 256/truecolor sequences still fall
  // back to inline style — rare, lesson-author-asked-for-literal.
  const html = createMemo(() => {
    const text = store.stdout();
    if (!text) return "";
    return Anser.ansiToHtml(Anser.escapeForHtml(text), { use_classes: true });
  });
  return (
    <div
      class="h-full overflow-auto p-3 font-mono text-xs"
      data-testid="playground-output"
    >
      <Show
        when={store.stdout()}
        fallback={
          <div class="flex h-full items-center justify-center text-foreground-subtle">
            no output yet
          </div>
        }
      >
        <pre class="whitespace-pre-wrap" innerHTML={html()} />
      </Show>
    </div>
  );
}
