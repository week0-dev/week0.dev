import { CardShell } from "./shared/card-shell";
import { renderToPng } from "../rasterize";
import type { HomeCardProps } from "../types";

export async function renderHomeCard(
  props: HomeCardProps,
): Promise<Uint8Array> {
  return renderToPng(
    CardShell({
      description: props.description,
    }),
  );
}
