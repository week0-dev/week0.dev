import { CardShell } from "./card-shell";
import { renderToPng } from "../rasterize";
import type { HomeCardProps } from "../types";

export async function renderHomeCard(
  props: HomeCardProps,
): Promise<Uint8Array> {
  // Home special-cases the shell: no title, no kicker — just the site
  // description at hero size. The top-row `week0.dev` wordmark already
  // names what you're looking at.
  return renderToPng(
    CardShell({
      description: props.description,
    }),
  );
}
