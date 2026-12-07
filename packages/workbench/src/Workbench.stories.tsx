import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { createSignal, onMount } from "solid-js";
import { Workbench } from "./Workbench";
import { split, stack } from "./tree";
import { createPersistedLayout } from "./persist";
import { openLayoutPanel } from "./ids";
import type { PanelLayout, PanelRegistry } from "./types";
import "solid-resizable-panels/styles.css";

const demoRegistry: PanelRegistry = {
  readme: {
    title: "README.md",
    content: () => (
      <div
        style={{
          padding: "12px",
          "font-size": "13px",
          "line-height": "1.4",
          height: "100%",
          "overflow-y": "auto",
        }}
      >
        <h3 style={{ margin: "0 0 8px 0" }}>Workbench demo</h3>
        <p>
          Drag tabs across stacks or onto edges to split. Resize dividers by
          dragging between panels.
        </p>
      </div>
    ),
  },
  editor: {
    title: "main.ts",
    content: () => (
      <pre
        style={{
          margin: 0,
          padding: "12px",
          "font-family": "ui-monospace, monospace",
          "font-size": "12px",
          "white-space": "pre",
          height: "100%",
          overflow: "auto",
        }}
      >{`function greet(name: string) {
  return \`Hello, \${name}!\`;
}

console.log(greet("World"));`}</pre>
    ),
  },
  terminal: {
    title: "Terminal",
    content: () => (
      <pre
        style={{
          margin: 0,
          padding: "12px",
          "font-family": "ui-monospace, monospace",
          "font-size": "12px",
          height: "100%",
        }}
      >{`$ node main.ts
Hello, World!
$ _`}</pre>
    ),
  },
  files: {
    title: "Files",
    content: () => (
      <div style={{ padding: "12px", "font-size": "13px" }}>
        <div>src/</div>
        <div style={{ "margin-left": "12px" }}>main.ts</div>
        <div style={{ "margin-left": "12px" }}>utils.ts</div>
        <div>README.md</div>
      </div>
    ),
  },
  problems: {
    title: "Problems",
    content: () => (
      <div style={{ padding: "12px", "font-size": "13px" }}>No problems.</div>
    ),
  },
  inspector: {
    title: "Inspector",
    content: () => (
      <div style={{ padding: "12px", "font-size": "13px" }}>
        Nothing selected.
      </div>
    ),
  },
};

const meta: Meta = {
  title: "Workbench/Workbench",
  render: () => null,
};

export default meta;

type Story = StoryObj;

function HostedWorkbench(props: { readonly initial: PanelLayout }) {
  const [layout, setLayout] = createSignal<PanelLayout>(props.initial);
  onMount(() => {
    (window as unknown as { __workbenchDebug__?: unknown }).__workbenchDebug__ =
      () => layout();
  });
  return (
    <div style={{ height: "600px", width: "100%", display: "flex" }}>
      <Workbench
        layout={layout()}
        registry={demoRegistry}
        onLayoutChange={setLayout}
      />
    </div>
  );
}

export const SinglePanel: Story = {
  render: () => (
    <HostedWorkbench initial={stack(["readme"], "readme", "root")} />
  ),
};

export const TabStackThreeTabs: Story = {
  render: () => (
    <HostedWorkbench
      initial={stack(["readme", "editor", "terminal"], "readme", "root")}
    />
  ),
};

export const TwoPanelHorizontalSplit: Story = {
  render: () => (
    <HostedWorkbench
      initial={split(
        "horizontal",
        [
          stack(["editor"], "editor", "L"),
          stack(["terminal"], "terminal", "R"),
        ],
        [60, 40],
        "root",
      )}
    />
  ),
};

export const TwoPanelVerticalSplit: Story = {
  render: () => (
    <HostedWorkbench
      initial={split(
        "vertical",
        [
          stack(["editor"], "editor", "T"),
          stack(["terminal"], "terminal", "B"),
        ],
        [70, 30],
        "root",
      )}
    />
  ),
};

export const IDELayout: Story = {
  render: () => (
    <HostedWorkbench
      initial={split(
        "horizontal",
        [
          stack(["files"], "files", "files"),
          split(
            "vertical",
            [
              stack(["editor", "readme"], "editor", "editor"),
              stack(["terminal", "problems"], "terminal", "bottom"),
            ],
            [70, 30],
            "middle",
          ),
          stack(["inspector"], "inspector", "inspector"),
        ],
        [20, 55, 25],
        "root",
      )}
    />
  ),
};

export const MissingRegistryEntry: Story = {
  render: () => (
    <HostedWorkbench
      initial={stack(["readme", "ghost-panel"], "ghost-panel", "root")}
    />
  ),
};

export const SixTabsReorder: Story = {
  render: () => (
    <HostedWorkbench
      initial={stack(
        ["readme", "editor", "terminal", "files", "problems", "inspector"],
        "readme",
        "root",
      )}
    />
  ),
};

export const PersistedLayout: Story = {
  render: () => {
    const [layout, setLayout] = createPersistedLayout(
      "wb-story:persisted",
      split(
        "horizontal",
        [
          stack(["editor"], "editor", "L"),
          stack(["terminal"], "terminal", "R"),
        ],
        [60, 40],
        "root",
      ),
    );
    onMount(() => {
      (
        window as unknown as { __workbenchDebug__?: unknown }
      ).__workbenchDebug__ = () => layout();
    });
    return (
      <div style={{ height: "600px", width: "100%", display: "flex" }}>
        <Workbench
          layout={layout()}
          registry={demoRegistry}
          onLayoutChange={setLayout}
        />
      </div>
    );
  },
};

export const DragSplitTarget: Story = {
  render: () => (
    <HostedWorkbench
      initial={split(
        "horizontal",
        [
          stack(["readme", "editor"], "readme", "left"),
          stack(["terminal"], "terminal", "right"),
        ],
        [50, 50],
        "root",
      )}
    />
  ),
};

export const LayoutTabOpen: Story = {
  render: () => {
    const defaultLayout = () =>
      split(
        "horizontal",
        [
          stack(["files"], "files", "files"),
          split(
            "vertical",
            [
              stack(["editor", "readme"], "editor", "editor"),
              stack(["terminal", "problems"], "terminal", "bottom"),
            ],
            [70, 30],
            "middle",
          ),
          stack(["inspector"], "inspector", "inspector"),
        ],
        [20, 55, 25],
        "root",
      );
    const [layout, setLayout] = createSignal<PanelLayout>(
      openLayoutPanel(defaultLayout()),
    );
    onMount(() => {
      (
        window as unknown as { __workbenchDebug__?: unknown }
      ).__workbenchDebug__ = () => layout();
    });
    return (
      <div style={{ height: "600px", width: "100%", display: "flex" }}>
        <Workbench
          layout={layout()}
          registry={demoRegistry}
          onLayoutChange={setLayout}
          rebuildLayout={defaultLayout}
        />
      </div>
    );
  },
};

export const LayoutTabNoReset: Story = {
  // Same as above but no rebuildLayout — the Reset button should render
  // disabled inside the Layout tab.
  render: () => {
    const [layout, setLayout] = createSignal<PanelLayout>(
      openLayoutPanel(stack(["readme", "editor"], "readme", "root")),
    );
    onMount(() => {
      (
        window as unknown as { __workbenchDebug__?: unknown }
      ).__workbenchDebug__ = () => layout();
    });
    return (
      <div style={{ height: "600px", width: "100%", display: "flex" }}>
        <Workbench
          layout={layout()}
          registry={demoRegistry}
          onLayoutChange={setLayout}
        />
      </div>
    );
  },
};
