import { Dynamic } from "solid-js/web";
import type { PanelLayout, SplitNode, StackNode } from "../types";
import { Split } from "./Split";
import { TabStack } from "../TabStack";

/**
 * Component-shaped recursion over the layout tree so Solid can keep
 * component instances stable across layout mutations. Using a plain
 * recursive function (e.g. `renderNode(layout)`) re-runs the function
 * body on every `props.layout` change and remounts every descendant —
 * including Monaco inside the editor tab, which loses state on every
 * tab-switch. `<Dynamic>` picks the component by `kind` and keeps the
 * selected one mounted as long as `kind` doesn't change (it never does
 * for a given node id).
 */
export function LayoutNode(props: { readonly node: PanelLayout }) {
  return (
    <Dynamic
      component={props.node.kind === "stack" ? TabStack : Split}
      node={props.node as StackNode & SplitNode}
    />
  );
}
