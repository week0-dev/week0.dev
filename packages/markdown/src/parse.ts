// Runtime markdown parser.
//
// The MDX side of `@week0/markdown` processes lesson bodies at build
// time via a Vite plugin. This entry is the opposite: a tiny
// `string → mdast.Root` function callers can walk at request time -
// used today by `@week0/og` to turn short descriptions into Satori node
// trees that match whatever an author would write in `conceptSummary`.
//
// Kept intentionally un-extended for now. If OG cards (or any other
// runtime surface) ever needs callouts / footnotes / strikethrough,
// wrap this with the appropriate `mdast-util-*` extensions from one
// place so every consumer stays in lockstep.

export { fromMarkdown } from "mdast-util-from-markdown";
export type { Root, RootContent, PhrasingContent, Parent } from "mdast";
