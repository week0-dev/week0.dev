import { CardShell } from "./shared/card-shell";
import { renderToPng } from "../rasterize";
import type { UnitCardProps } from "../types";

export async function renderUnitCard(
  props: UnitCardProps,
): Promise<Uint8Array> {
  return renderToPng(
    CardShell({
      kicker: "Unit",
      title: props.title,
      description: props.description,
    }),
  );
}
