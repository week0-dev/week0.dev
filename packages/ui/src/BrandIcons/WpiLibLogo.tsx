import type { JSX } from "solid-js";

export type WpiLibLogoProps = {
  size?: number | string;
  class?: string;
  title?: string;
};

// Mark derived from wpilibsuite/branding (export/svg/wpilib-icon.svg,
// CC BY 4.0). Red keeps the WPI brand red; the gray glyph uses
// currentColor so the logo stays legible in any palette.
export function WpiLibLogo(props: WpiLibLogoProps): JSX.Element {
  const size = () => props.size ?? 32;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 238.12447 238.12416"
      width={size()}
      height={size()}
      role="img"
      aria-label={props.title ?? "WPILib"}
      class={props.class}
    >
      <g transform="matrix(4.4763239,0,0,4.7111031,0.43515434,-262.66882)">
        <polygon
          points="27.71,83.14 24.44,97.67 12.55,97.67 0.04,81.59 12.55,65.51 23.79,65.51 23.79,68.54 14.04,68.54 3.89,81.59 14.04,94.63 22.01,94.63 24.6,83.14 "
          fill="#aa182c"
        />
        <polygon
          points="52.94,81.59 40.44,97.67 29.2,97.67 29.2,94.63 38.95,94.63 49.1,81.59 38.95,68.54 30.99,68.54 28.4,80.04 25.29,80.04 28.56,65.51 40.44,65.51 "
          fill="currentColor"
        />
        <polygon
          points="19.23,91.38 19.04,91.53 15.51,91.53 7.82,81.59 15.51,71.64 19.34,71.64 11.66,81.59 "
          fill="#aa182c"
        />
        <polygon
          points="33.76,91.38 33.96,91.53 37.48,91.53 45.17,81.59 37.48,71.64 33.66,71.64 41.34,81.59 "
          fill="currentColor"
        />
      </g>
    </svg>
  );
}
