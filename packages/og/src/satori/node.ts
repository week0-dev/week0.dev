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
