import { createContext, useContext, type Component, type JSX } from "solid-js";

export type MdxAnchorProps = {
  href?: string;
  children?: JSX.Element;
} & Record<string, unknown>;

// Set by the app to override the default `a` component used by MDX.
// Lets `web/` inject a Link that emits absolute hrefs and keeps TanStack
// client-side routing - without `@week0/markdown` having to depend on
// paraglide or TanStack Router.
export const MdxAnchorOverrideContext = createContext<
  Component<MdxAnchorProps> | undefined
>(undefined);

export function useMdxAnchorOverride(): Component<MdxAnchorProps> | undefined {
  return useContext(MdxAnchorOverrideContext);
}
