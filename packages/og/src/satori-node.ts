// The in-memory shape Satori consumes. We produce it directly (no
// React, no JSX factory) so the package has no UI-framework dep.
// The `el()` helper below is the one shared way to build a node —
// template files and the markdown renderer both import it from here
// so there's only one definition to read.

export type SatoriNode = {
  type: string;
  props: {
    style?: Record<string, unknown>;
    children?: SatoriChildren;
  };
};

export type SatoriChildren = string | SatoriNode | (string | SatoriNode)[];

export function el(
  type: string,
  style: Record<string, unknown>,
  children?: SatoriChildren,
): SatoriNode {
  return {
    type,
    props: children === undefined ? { style } : { style, children },
  };
}
