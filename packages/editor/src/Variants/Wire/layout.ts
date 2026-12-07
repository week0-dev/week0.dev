import { split, stack, type PanelLayout } from "@week0/workbench";

/**
 * Wire layout — article on the left, hardware canvas on the right.
 * No editor, no files, no console. Caller supplies the article body
 * via articleSlot; the canvas tab is always present.
 */
export function defaultWireLayout(): PanelLayout {
  return split(
    "horizontal",
    [
      stack(["article"], "article", "article-col"),
      stack(["wire"], "wire", "wire-col"),
    ],
    [40, 60],
    "root",
  );
}
