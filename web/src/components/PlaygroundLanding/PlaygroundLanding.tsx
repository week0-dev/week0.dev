import type { Component, JSX } from "solid-js";
import { AiOutlineFolderOpen } from "solid-icons/ai/AiOutlineFolderOpen";
import { AiOutlineTrophy } from "solid-icons/ai/AiOutlineTrophy";
import { JavaLogo, WpiLibLogo } from "@week0/ui";

type IconComponent = Component<{ size: number; class?: string }>;

type Tile = {
  key: string;
  title: string;
  subtext?: string;
  icon?: IconComponent;
  onClick?: () => void;
  disabled?: boolean;
  badge?: string;
};

function TileButton(props: Tile) {
  const content: JSX.Element = (
    <>
      <div class="flex items-center">
        {props.icon ? (
          <>
            {/* smaller on narrow screens, larger once the tile has room */}
            <props.icon size={28} class="text-foreground-muted sm:hidden" />
            <props.icon
              size={48}
              class="hidden text-foreground-muted sm:block"
            />
          </>
        ) : (
          <div class="h-7 w-7 sm:h-12 sm:w-12" aria-hidden="true" />
        )}
      </div>
      <div class="mt-auto flex flex-col gap-1.5">
        <div class="text-base font-semibold tracking-tight sm:text-lg">
          {props.title}
        </div>
        {props.subtext ? (
          <div class="text-sm text-foreground-muted">{props.subtext}</div>
        ) : null}
        {props.badge ? (
          <div class="mt-1 inline-block w-fit rounded border border-background-offset px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-foreground-subtle">
            {props.badge}
          </div>
        ) : null}
      </div>
    </>
  );
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      class="flex h-full w-full flex-col items-start gap-6 rounded-lg border border-background-offset bg-background p-4 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-accent-primary enabled:hover:bg-background-offset disabled:cursor-not-allowed disabled:opacity-60 sm:p-6"
    >
      {content}
    </button>
  );
}

export function PlaygroundLanding(props: {
  onStartJava: () => void;
  /** Click handler for the WPILib tile. When omitted the tile shows
   *  as "Coming soon" — lets us gate the tile behind a flag without
   *  touching the landing's layout. */
  onStartWpilib?: () => void;
  onOpenExisting: () => void;
  onReferenceCompleted: () => void;
}) {
  const tiles: Tile[] = [
    {
      key: "java",
      title: "Start a Java project",
      icon: JavaLogo,
      onClick: props.onStartJava,
    },
    {
      key: "wpilib",
      title: "Start a WPILib project",
      icon: WpiLibLogo,
      ...(props.onStartWpilib
        ? { onClick: props.onStartWpilib }
        : { disabled: true, badge: "Coming soon" }),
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
    <div class="mx-auto flex h-full max-w-6xl flex-col gap-6 px-6 py-8">
      <h1 class="text-2xl font-semibold tracking-tight">Playground</h1>
      <ul class="grid min-h-0 flex-1 auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2">
        {tiles.map((t) => (
          <li class="flex">
            <TileButton {...t} />
          </li>
        ))}
      </ul>
    </div>
  );
}
