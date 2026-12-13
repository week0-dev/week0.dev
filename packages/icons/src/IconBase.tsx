import type { JSX } from "solid-js";
import { splitProps } from "solid-js";

export function IconBase(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  const [local, rest] = splitProps(props, ["size"]);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={local.size ?? "1em"}
      height={local.size ?? "1em"}
      fill="currentColor"
      {...rest}
    />
  );
}
