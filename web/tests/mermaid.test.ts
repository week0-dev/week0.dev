// The build-time half of ```mermaid support, plus the markdown projection
// that has to hand the diagram source back out.

import { describe, it, expect } from "vitest";
import { htmlToMarkdown } from "@week0/markdown";
import { remarkMermaid } from "@week0/markdown/remark-mermaid";

type Root = Parameters<ReturnType<typeof remarkMermaid>>[0];
type Code = Extract<Root["children"][number], { type: "code" }>;
type MdxJsxFlowElement = Extract<
  Root["children"][number],
  { type: "mdxJsxFlowElement" }
>;

const FLOW = "flowchart LR\n  A[Driver station] --> B{Enabled?}";

const fence = (lang: string, value: string): Code => ({
  type: "code",
  lang,
  value,
  position: {
    start: { line: 7, column: 1 },
    end: { line: 10, column: 4 },
  },
});

async function run(...children: Code[]) {
  const tree: Root = { type: "root", children };
  await remarkMermaid()(tree, {
    fail(reason, { place }) {
      throw new Error(`${place?.start.line}: ${reason}`);
    },
  });
  return tree.children as unknown as (MdxJsxFlowElement | Code)[];
}

function attribute(node: MdxJsxFlowElement | Code, name: string): string {
  if (node.type === "code") throw new Error("fence was not rewritten");
  for (const attr of node.attributes) {
    if (attr.type !== "mdxJsxAttribute" || attr.name !== name) continue;
    if (attr.value && typeof attr.value === "object") {
      return JSON.parse(attr.value.value) as string;
    }
  }
  throw new Error(`no ${name} attribute`);
}

describe("remarkMermaid", () => {
  it("replaces a mermaid fence with a drawn <Mermaid>", async () => {
    const [node] = await run(fence("mermaid", FLOW));
    expect(node).toMatchObject({ type: "mdxJsxFlowElement", name: "Mermaid" });
    expect(attribute(node!, "source")).toBe(FLOW);
    const svg = attribute(node!, "svg");
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain("Driver station");
    expect(svg).toContain("var(--mermaid-mainBkg");
  });

  it("leaves other fences alone", async () => {
    const java = fence("java", "int x = 1;");
    expect(await run(java)).toEqual([java]);
  });

  it("gives identical diagrams distinct, repeatable ids", async () => {
    const ids = async () =>
      (await run(fence("mermaid", FLOW), fence("mermaid", FLOW))).map(
        (n) => attribute(n, "svg").match(/ id="([^"]+)"/)![1],
      );
    const first = await ids();
    expect(new Set(first).size).toBe(2);
    expect(await ids()).toEqual(first);
  });

  it("fails at the fence's position on invalid syntax", async () => {
    await expect(
      run(fence("mermaid", "flowchart LR\n  A -->")),
    ).rejects.toThrow(/^7: Invalid mermaid diagram: .*Expected a node id/);
  });
});

describe("htmlToMarkdown - mermaid", () => {
  it("emits the diagram source as a fence", async () => {
    const html = `<pre><code class="language-mermaid">A[x &lt; y &amp; z] --&gt; B</code></pre>`;
    expect((await htmlToMarkdown(html)).trim()).toBe(
      "```mermaid\nA[x < y & z] --> B\n```",
    );
  });

  it("decodes entities in code but not in prose", async () => {
    const md = async (html: string) => (await htmlToMarkdown(html)).trim();
    expect(await md("<p><code>List&lt;String&gt;</code></p>")).toBe(
      "`List<String>`",
    );
    expect(await md("<p>a &lt;b&gt; c</p>")).toBe("a &lt;b&gt; c");
    expect(await md("<code>&amp;lt;</code>")).toBe("`&lt;`");
  });
});
