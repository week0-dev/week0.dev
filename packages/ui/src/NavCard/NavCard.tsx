import { Show } from "solid-js";
import { AiOutlineArrowLeft } from "solid-icons/ai/AiOutlineArrowLeft";
import { AiOutlineArrowRight } from "solid-icons/ai/AiOutlineArrowRight";
import {
  ImportanceBadge,
  type LessonImportance,
} from "../ImportanceBadge/ImportanceBadge";

export type NavCardDirection = "prev" | "next";

export type NavCardProps = {
  href: string;
  /** Small uppercase label on top (e.g. "Previous", "Next", "Skip to unread"). */
  label: string;
  title: string;
  importance: LessonImportance;
  /** `prev` renders the arrow on the left and left-aligns the title; `next`
   * mirrors it. The importance badge is placed opposite the label so it sits
   * toward the card's content edge. */
  direction: NavCardDirection;
  /** Optional link `rel` hint — set `"prev"` / `"next"` for the primary
   * sequential pair, omit for skip-style secondary links. */
  rel?: string;
};

export function NavCard(props: NavCardProps) {
  const isNext = () => props.direction === "next";
  return (
    <a
      href={props.href}
      rel={props.rel}
      class="group flex min-w-0 items-center gap-3 rounded border border-app-border px-4 py-3 hover:bg-background-offset"
      classList={{
        "justify-end text-right": isNext(),
        "text-left": !isNext(),
      }}
    >
      <Show when={!isNext()}>
        <AiOutlineArrowLeft class="shrink-0 text-base text-foreground-muted group-hover:text-foreground" />
      </Show>
      <span class="min-w-0 flex-1">
        <span class="flex items-center justify-between gap-2">
          <Show when={isNext()}>
            <ImportanceBadge importance={props.importance} />
          </Show>
          <span class="font-mono text-[10px] uppercase tracking-widest text-foreground-muted">
            {props.label}
          </span>
          <Show when={!isNext()}>
            <ImportanceBadge importance={props.importance} />
          </Show>
        </span>
        <span class="block break-words text-sm font-medium">{props.title}</span>
      </span>
      <Show when={isNext()}>
        <AiOutlineArrowRight class="shrink-0 text-base text-foreground-muted group-hover:text-foreground" />
      </Show>
    </a>
  );
}
