import { split, stack, type PanelLayout } from "@week0/workbench";

/**
 * Wire layout — article on the left, hardware canvas on the right.
 * No editor, no files, no console. Caller supplies the article body
 * via articleSlot; the canvas tab is always present.
 *
 * On a narrow viewport (`mobile`), both collapse into a single tab
 * stack (article active). Replay is injected into the `wire` stack
 * separately by Wire.tsx; on mobile the single stack keeps the `wire`
 * id so that injection targets the right node.
 */
export function defaultWireLayout(
  opts: { mobile?: boolean } = {},
): PanelLayout {
  console.log("[layout.wire] apply", {
    variant: opts.mobile ? "mobile" : "desktop",
  });
  if (opts.mobile) {
    return stack(["article", "wire"], "article", "wire");
  }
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
