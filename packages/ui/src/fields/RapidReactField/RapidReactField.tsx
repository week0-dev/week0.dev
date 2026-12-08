import { Show, type JSX } from "solid-js";
import darkSrc from "./RapidReactFieldRender-Dark.png";
import lightSrc from "./RapidReactFieldRender-Light.png";
import superDarkSrc from "./RapidReactFieldRender-SuperDark.png";
import whiteSrc from "./RapidReactFieldRender-White.png";

export type RapidReactFieldVariant = "dark" | "light" | "super-dark" | "white";

export type RapidReactFieldProps = {
  variant?: RapidReactFieldVariant;
  alt?: string;
  description?: JSX.Element;
};

const SOURCES: Record<RapidReactFieldVariant, string> = {
  dark: darkSrc,
  light: lightSrc,
  "super-dark": superDarkSrc,
  white: whiteSrc,
};

export function RapidReactField(props: RapidReactFieldProps): JSX.Element {
  const src = () => SOURCES[props.variant ?? "dark"];
  const alt = () =>
    props.alt ?? "Top-down render of the 2022 FRC Rapid React field";
  return (
    <figure class="not-prose my-6 flex flex-col gap-2">
      <img
        src={src()}
        alt={alt()}
        class="w-full rounded border border-background-offset bg-background-offset/30"
      />
      <figcaption class="text-xs leading-snug text-foreground-muted">
        <Show when={props.description}>
          <span>{props.description} </span>
        </Show>
        Field render by Mikal &ldquo;MikLast&rdquo; Dieatrick (
        <a
          href="https://www.chiefdelphi.com/t/2022-top-down-field-renders/399031"
          target="_blank"
          rel="noreferrer"
          class="text-accent-primary underline"
        >
          Chief Delphi
        </a>
        ).
      </figcaption>
    </figure>
  );
}
