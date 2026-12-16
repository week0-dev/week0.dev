// We use this component for various titles/descriptions so that bold works correctly

import { createMemo, type Component, type JSX } from "solid-js";

// Matches **bold**, *italic*, or `code`. Flat only — content between the
// markers cannot itself contain markers, so nesting is unsupported by design.
const TOKEN = /(\*\*[^*]+\*\*)|(\*[^*]+\*)|(`[^`]+`)/g;

function parse(text: string): JSX.Element {
  const parts: JSX.Element[] = [];

  let cursor = 0;

  for (const match of text.matchAll(TOKEN)) {
    const idx = match.index ?? 0;

    if (idx > cursor) parts.push(text.slice(cursor, idx));

    const [whole, bold, italic, code] = match;

    if (bold !== undefined) parts.push(<strong>{bold.slice(2, -2)}</strong>);
    else if (italic !== undefined) parts.push(<em>{italic.slice(1, -1)}</em>);
    else if (code !== undefined) parts.push(<code>{code.slice(1, -1)}</code>);

    cursor = idx + whole.length;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

export const InlineMarkdown: Component<{ children: string }> = (props) => {
  const rendered = createMemo(() => parse(props.children));
  return <>{rendered()}</>;
};
