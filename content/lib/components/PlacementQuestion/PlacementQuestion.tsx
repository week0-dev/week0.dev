import { createMemo, type JSX } from "solid-js";
import {
  PlacementQuestionCard,
  type PlacementCoveredLesson,
} from "@learnrobotics/ui";
import { useLessonLinkResolver } from "../../lesson-link";
import type { PlacementQuestionEntry } from "../../placement";

export type PlacementQuestionProps = {
  entry: PlacementQuestionEntry;
  index: number;
  total: number;
  children: JSX.Element;
  actions: JSX.Element;
  feedback?: JSX.Element;
};

/**
 * Resolves the covered LessonIds against the active LessonLinkContext
 * and hands them to the headless PlacementQuestionCard. When no resolver
 * is mounted (e.g. the markdown-projection render at /units/.../*.md),
 * falls back to a slug-only placement card so SSR projection doesn't
 * crash.
 */
export function PlacementQuestion(props: PlacementQuestionProps) {
  const resolver = useLessonLinkResolver();

  const coveredLessons = createMemo<readonly PlacementCoveredLesson[]>(() =>
    props.entry.covers.map((id) => {
      if (resolver) {
        const link = resolver.resolve(id);
        if (link) return link;
      }
      const segments = id.split("/");
      return {
        href: `/units/${id}`,
        unitTitle: segments[0] ?? id,
        chapterTitle: segments[1] ?? "",
        lessonTitle: segments[2] ?? id,
      };
    }),
  );

  return (
    <PlacementQuestionCard
      index={props.index}
      total={props.total}
      coveredLessons={coveredLessons()}
      feedback={props.feedback}
      actions={props.actions}
    >
      {props.children}
    </PlacementQuestionCard>
  );
}
