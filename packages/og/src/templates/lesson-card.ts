import { CardShell } from "./card-shell";
import { renderToPng } from "../rasterize";
import type { LessonCardProps } from "../types";

export async function renderLessonCard(
  props: LessonCardProps,
): Promise<Uint8Array> {
  return renderToPng(
    CardShell({
      kicker: "Lesson",
      title: props.title,
      description: props.description,
    }),
  );
}
