import { useLinkProps } from "@tanstack/solid-router";
import { splitProps, type JSX } from "solid-js";
import { currentOrigin } from "~/lib/head/current-origin";

const EXTERNAL_HREF = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

export function absolutizeHref<T extends string | null | undefined>(
  href: T,
): T | string {
  if (!href || EXTERNAL_HREF.test(href)) return href;
  return `${currentOrigin()}${href.startsWith("/") ? href : `/${href}`}`;
}

// Our Link has two modes:
//
// - `to`: explicit TanStack navigation. Goes through `useLinkProps` so
//   client-side routing, preload-on-intent, and active styling stay wired.
//   Rendered `href` is absolutized afterward.
// - `href`: authored-link mode (MDX `[text](/foo)`, direct `<a>` escape
//   hatches). Renders a plain anchor with an absolute href. No TanStack -
//   authored hrefs may already contain the locale basepath (e.g.
//   `/en/settings`) which TanStack's output rewrite would double-prefix.
//   Browsers follow the absolute URL, which the server handles correctly.
export type LinkProps = JSX.IntrinsicElements["a"] & {
  to?: string;
  href?: string;
};

export function Link(props: LinkProps): JSX.Element {
  const [local, rest] = splitProps(props, ["to", "href", "children"]);
  if (local.to !== undefined) {
    const linkProps = useLinkProps({ ...rest, to: local.to } as never);
    const resolvedHref = () =>
      absolutizeHref(linkProps.href as string | undefined);
    return (
      <a {...linkProps} href={resolvedHref()}>
        {local.children}
      </a>
    );
  }
  return (
    <a href={absolutizeHref(local.href)} {...rest}>
      {local.children}
    </a>
  );
}
