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
  // `min-w-0 + w-full` on the outer, plus `absolute inset-0` for the
  // scroll container, is what keeps wide output (long stack traces,
  // decorative ASCII banners) from pushing the pane's intrinsic size
  // out through the workbench's flex sizing. See DepsPane for the
  // same pattern + a longer explanation.
  return (
    <div class="relative h-full w-full" data-testid="playground-output">
      <Show
        when={store.stdout()}
        fallback={
          <div class="absolute inset-0 flex items-center justify-center text-foreground-subtle">
            no output yet
          </div>
        }
      >
        <div class="absolute inset-0 overflow-auto p-3 font-mono text-xs">
          <pre class="whitespace-pre-wrap" innerHTML={html()} />
        </div>
      </Show>
    </div>
  );
}
