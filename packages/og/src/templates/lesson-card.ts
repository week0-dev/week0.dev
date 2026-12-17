import { CardShell } from "./shared/card-shell";
import { renderToPng } from "../rasterize";
import type { LessonCardProps } from "../types";

export async function renderLessonCard(
  props: LessonCardProps,
): Promise<Uint8Array> {
  return renderToPng(
    CardShell({
      kicker: "Lesson",
      breadcrumb: `${props.unitTitle} - ${props.chapterTitle}`,
      title: props.title,
      description: props.description,
    }),
  );
}
