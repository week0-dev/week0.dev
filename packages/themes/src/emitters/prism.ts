// Prism CSS emitter. The static output references palette CSS vars, not
// hex values - so a palette swap re-paints every `.token.*` without
// regenerating this stylesheet. It only needs to run once at build (or
// import) time.

import { roleToCssVarName } from "../types";

const PRISM_TO_ROLE: Record<string, Parameters<typeof roleToCssVarName>[0]> = {
  keyword: "token.keyword",
  "keyword.control": "token.keyword",
  string: "token.string",
  number: "token.number",
  comment: "token.comment",
  function: "token.function",
  "function-variable": "token.function",
  "class-name": "token.type",
  builtin: "token.type",
  variable: "token.variable",
  operator: "token.operator",
  punctuation: "token.operator",
};

/** Emit a Prism stylesheet that maps `.token.<class>` selectors to
 *  `var(--palette-token-<role>)`. The host app imports this once; palette
 *  changes propagate through the CSS variables. */
export function buildPrismCss(): string {
  const lines: string[] = [];
  for (const [prismClass, role] of Object.entries(PRISM_TO_ROLE)) {
    lines.push(
      `.token.${prismClass} { color: var(${roleToCssVarName(role)}); }`,
    );
  }
  // Base block-level styling - background + foreground inherit from
  // the surrounding element, so prose code blocks in a dark palette
  // chrome look coherent without per-palette rules.
  lines.unshift(
    `code[class*="language-"],\npre[class*="language-"] {`,
    `  color: var(${roleToCssVarName("editor.foreground")});`,
    `  background: var(${roleToCssVarName("editor.background")});`,
    `  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;`,
    `}`,
  );
  return lines.join("\n");
}
