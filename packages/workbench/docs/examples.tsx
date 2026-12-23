import { createSignal, onMount, Show, type JSX } from "solid-js";
import { Workbench } from "../src/Workbench";
import { openLayoutPanel } from "../src/ids";
import { split, stack } from "../src/tree";
import type { PanelLayout, PanelRegistry } from "../src/types";

const registry: PanelRegistry = {
  readme: {
    title: "README.md",
    content: () => (
      <div class="h-full overflow-auto bg-background p-3 text-xs text-foreground">
        <p class="mb-2 font-semibold">Workbench</p>
        <p class="text-foreground-muted">
          Drag a tab onto another stack's center or edges. Drag the dividers
          between panels to resize.
        </p>
      </div>
    ),
  },
  editor: {
    title: "main.ts",
    content: () => (
      <pre class="m-0 h-full overflow-auto bg-editor-background p-3 font-mono text-xs leading-relaxed">
        <span class="text-token-keyword">function</span>{" "}
        <span class="text-token-function">greet</span>
        <span class="text-token-operator">(</span>
        <span class="text-token-variable">name</span>
        <span class="text-token-operator">:</span>{" "}
        <span class="text-token-type">string</span>
        <span class="text-token-operator">)</span> {"{"}
        {"\n"} <span class="text-token-keyword">return</span>{" "}
        <span class="text-token-string">
          `Hello, ${"${"}name{"}"}!`
        </span>
        ;{"\n"}
        {"}"}
      </pre>
    ),
  },
  output: {
    title: "Output",
    content: () => (
      <pre class="m-0 h-full bg-background p-3 font-mono text-xs text-foreground-muted">
        $ node main.ts{"\n"}Hello, World!{"\n"}$ _
      </pre>
    ),
  },
  files: {
    title: "Files",
    content: () => (
      <div class="h-full bg-background p-3 text-xs text-foreground">
        <div>src/</div>
        <div class="ml-3 text-foreground-muted">main.ts</div>
        <div class="ml-3 text-foreground-muted">utils.ts</div>
        <div>README.md</div>
      </div>
    ),
  },
  terminal: {
    title: "Terminal",
    content: () => (
      <pre class="m-0 h-full bg-background p-3 font-mono text-xs text-foreground-muted">
        $ pnpm test{"\n"}✓ 42 passed
      </pre>
    ),
  },
  inspector: {
    title: "Inspector",
    content: () => (
      <div class="h-full bg-background p-3 text-xs text-foreground-muted">
        Nothing selected.
      </div>
    ),
  },
};

function Frame(props: { readonly children: JSX.Element }) {
  const [mounted, setMounted] = createSignal(false);
  onMount(() => setMounted(true));
  return (
    <div class="not-prose my-6 flex h-[320px] w-full overflow-hidden rounded border border-background-offset">
      <Show
        when={mounted()}
        fallback={<div class="flex-1 bg-background-offset/30" />}
      >
        {props.children}
      </Show>
    </div>
  );
}

function Hosted(props: {
  readonly initial: PanelLayout;
  readonly rebuildLayout?: () => PanelLayout;
}) {
  const [layout, setLayout] = createSignal<PanelLayout>(props.initial);
  return (
    <Workbench
      layout={layout()}
      registry={registry}
      onLayoutChange={setLayout}
      rebuildLayout={props.rebuildLayout}
    />
  );
}

export function BasicSplitExample() {
  return (
    <Frame>
      <Hosted
        initial={split(
          "horizontal",
          [stack(["readme"], "readme"), stack(["editor", "output"], "editor")],
          [40, 60],
        )}
      />
    </Frame>
  );
}

export function IdeLayoutExample() {
  return (
    <Frame>
      <Hosted
        initial={split(
          "horizontal",
          [
            stack(["files"], "files"),
            split(
              "vertical",
              [
                stack(["editor", "readme"], "editor"),
                stack(["terminal", "output"], "terminal"),
              ],
              [65, 35],
            ),
            stack(["inspector"], "inspector"),
          ],
          [20, 55, 25],
        )}
      />
    </Frame>
  );
}

export function LayoutTabExample() {
  const defaultLayout = () =>
    split(
      "horizontal",
      [stack(["readme"], "readme"), stack(["editor", "output"], "editor")],
      [40, 60],
    );
  return (
    <Frame>
      <Hosted
        initial={openLayoutPanel(defaultLayout())}
        rebuildLayout={defaultLayout}
      />
    </Frame>
  );
}
