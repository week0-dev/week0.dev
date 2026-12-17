// Emitters are pure - snapshot their output on a stable palette to
// catch regressions cheaply.

import { describe, it, expect } from "vitest";
import { buildCssVars, buildCssVarsBlock } from "../src/emitters/css";
import { buildMonacoTheme } from "../src/emitters/monaco";
import { buildPrismCss } from "../src/emitters/prism";
import { findBuiltinTheme } from "../src/catalog";

const monokai = findBuiltinTheme("monokai-dark")!;
const vscLight = findBuiltinTheme("vscode-light")!;

describe("buildCssVars", () => {
  it("emits one --palette-<role> line per role", () => {
    const out = buildCssVars(monokai.palette);
    expect(out).toContain("--palette-app-background: #1e1f1c;");
    expect(out).toContain("--palette-editor-background: #272822;");
    expect(out).toContain("--palette-token-keyword: #f92672;");
  });

  it("wraps in :root[data-palette=<id>]", () => {
    const out = buildCssVarsBlock(monokai);
    expect(out.startsWith(':root[data-palette="monokai-dark"] {')).toBe(true);
    expect(out.endsWith("}")).toBe(true);
  });
});

describe("buildMonacoTheme", () => {
  it("picks the Monaco base from meta", () => {
    expect(buildMonacoTheme(monokai).base).toBe("vs-dark");
    expect(buildMonacoTheme(vscLight).base).toBe("vs");
  });

  it("strips # from rule foregrounds, keeps # on colors", () => {
    const t = buildMonacoTheme(monokai);
    const keyword = t.rules.find((r) => r.token === "keyword")!;
    expect(keyword.foreground).toBe("f92672");
    expect(t.colors["editor.background"]).toBe("#272822");
  });

  it("maps every editor color we care about", () => {
    const t = buildMonacoTheme(monokai);
    expect(t.colors["editor.background"]).toBeTruthy();
    expect(t.colors["editor.foreground"]).toBeTruthy();
    expect(t.colors["editorCursor.foreground"]).toBeTruthy();
    expect(t.colors["editorError.foreground"]).toBeTruthy();
  });
});

describe("buildPrismCss", () => {
  it("references var(--palette-token-*), not hex", () => {
    const css = buildPrismCss();
    expect(css).toMatch(/var\(--palette-token-keyword\)/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{6}/);
  });

  it("includes a block-level language-* selector", () => {
    const css = buildPrismCss();
    expect(css).toContain('code[class*="language-"]');
  });
});
