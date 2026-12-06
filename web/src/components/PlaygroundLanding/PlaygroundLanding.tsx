import type { Component, JSX } from "solid-js";
import { AiOutlineJava } from "solid-icons/ai/AiOutlineJava";
import { AiOutlineFolderOpen } from "solid-icons/ai/AiOutlineFolderOpen";
import { AiOutlineTrophy } from "solid-icons/ai/AiOutlineTrophy";

type Tile = {
  key: string;
  title: string;
  subtext?: string;
  icon?: Component<{ size: number; class?: string }>;
  onClick?: () => void;
  disabled?: boolean;
  badge?: string;
};

function TileButton(props: Tile) {
  const content: JSX.Element = (
    <>
      <div class="flex h-10 items-center">
        {props.icon ? (
          <props.icon size={32} class="text-foreground-muted" />
        ) : (
          <div class="h-8 w-8" aria-hidden="true" />
        )}
      </div>
      <div class="mt-4 text-base font-semibold tracking-tight">
        {props.title}
      </div>
      {props.subtext ? (
        <div class="mt-1 text-xs text-foreground-muted">{props.subtext}</div>
      ) : null}
      {props.badge ? (
        <div class="mt-2 inline-block rounded border border-background-offset px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-foreground-subtle">
          {props.badge}
        </div>
      ) : null}
    </>
  );
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      class="flex min-h-40 flex-col items-start rounded border border-background-offset bg-background p-5 text-left transition enabled:hover:border-accent-primary enabled:hover:bg-background-offset disabled:cursor-not-allowed disabled:opacity-60"
    >
      {content}
    </button>
  );
}

export function PlaygroundLanding(props: {
  onStartJava: () => void;
  onOpenExisting: () => void;
  onReferenceCompleted: () => void;
}) {
  const tiles: Tile[] = [
    {
      key: "java",
      title: "Start a Java project",
      icon: AiOutlineJava,
      onClick: props.onStartJava,
    },
    {
      key: "wpilib",
      title: "Start a WPILib project",
      disabled: true,
      badge: "Coming soon",
    },
    {
      key: "open",
      title: "Open existing project",
      subtext: "Includes everything you write for lessons and in playground",
      icon: AiOutlineFolderOpen,
      onClick: props.onOpenExisting,
    },
    {
      key: "completed",
      title: "Reference completed projects",
      icon: AiOutlineTrophy,
      onClick: props.onReferenceCompleted,
    },
  ];

  return (
    <div class="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <h1 class="text-xl font-semibold tracking-tight">Playground</h1>
      <ul class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {tiles.map((t) => (
          <li>
            <TileButton {...t} />
          </li>
        ))}
      </ul>
    </div>
  );
}
