import type { JSX } from "solid-js";

export type TopBarVariant = "docked" | "floating";

export type TopBarShellProps = {
  /** `"docked"` sits flush with a bottom divider; `"floating"` drops the divider
   * and gains extra top/left/right padding so the bar reads as a detached strip
   * above the page. Defaults to `"docked"`. */
  variant?: TopBarVariant;
  /** Main row contents (left group + right group). */
  children: JSX.Element;
  /** Optional second row shown below the main row — used for a mobile
   * breadcrumb or nav strip. Rendered inside the same `<header>` so a `border-t`
   * on it reads as an internal divider, not the shell's bottom edge. */
  mobileRow?: JSX.Element;
};

export function TopBarShell(props: TopBarShellProps) {
  const variant = () => props.variant ?? "docked";
  return (
    <header
      classList={{
        "border-b border-background-offset": variant() === "docked",
      }}
    >
      <div
        class="flex items-center justify-between gap-2.5"
        classList={{
          "px-3 py-1.5": variant() === "docked",
          "px-5 pt-3 pb-1.5": variant() === "floating",
        }}
      >
        {props.children}
      </div>
      {props.mobileRow}
    </header>
  );
}
