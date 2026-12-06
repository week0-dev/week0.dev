import { For, Show, createMemo, createSignal } from "solid-js";
import { SnippetCard } from "./SnippetCard";

export type SnippetItem = {
  id: string;
  title: string;
  description?: string;
  language: "java" | "markdown";
  body: readonly string[];
};

export type SnippetsPaneProps = {
  snippets: readonly SnippetItem[];
  tabSize: () => number;
};

export function SnippetsPane(props: SnippetsPaneProps) {
  const [query, setQuery] = createSignal("");

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    if (!q) return props.snippets;
    const scored: Array<{ item: SnippetItem; score: number }> = [];
    for (const item of props.snippets) {
      const score = scoreSnippet(item, q);
      if (score > 0) scored.push({ item, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.item);
  });

  return (
    <div class="flex h-full flex-col overflow-hidden">
      <Show
        when={props.snippets.length > 0}
        fallback={
          <div class="px-4 py-3">
            <p class="text-xs text-foreground-muted">
              No snippets attached to this lesson.
            </p>
          </div>
        }
      >
        <div class="flex flex-col gap-2 border-b border-background-offset px-4 pb-3 pt-3">
          <p class="text-xs text-foreground-muted">
            Reference snippets. Copy any into the editor on the right.
          </p>
          <input
            type="search"
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
            placeholder="Search snippets…"
            aria-label="Search snippets"
            class="w-full rounded border border-background-offset bg-background px-2 py-1 text-xs text-foreground placeholder:text-foreground-subtle focus:border-accent-primary focus:outline-none"
          />
        </div>
        <div class="flex-1 overflow-auto px-4 py-3">
          <Show
            when={filtered().length > 0}
            fallback={
              <p class="text-xs text-foreground-muted">
                No snippets match "{query()}".
              </p>
            }
          >
            <div class="flex flex-col gap-3">
              <For each={filtered()}>
                {(s) => (
                  <SnippetCard
                    title={s.title}
                    description={s.description}
                    language={s.language}
                    body={s.body}
                    tabSize={props.tabSize()}
                  />
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}

function scoreSnippet(item: SnippetItem, query: string): number {
  // Title gets the heaviest weight, then description, then language, then
  // body text.
  const title = fuzzyScore(query, item.title.toLowerCase());
  const desc = item.description
    ? fuzzyScore(query, item.description.toLowerCase())
    : 0;
  const lang = fuzzyScore(query, item.language.toLowerCase());
  const body = fuzzyScore(query, item.body.join("\n").toLowerCase());
  return title * 3 + desc * 2 + lang * 1.5 + body;
}

// Subsequence fuzzy match: all query chars must appear in order in target.
// Score rewards consecutive runs and word-boundary starts.
function fuzzyScore(query: string, target: string): number {
  if (!query) return 1;
  if (!target) return 0;
  let qi = 0;
  let score = 0;
  let streak = 0;
  let prevIdx = -1;
  for (let ti = 0; ti < target.length && qi < query.length; ti++) {
    if (target[ti] !== query[qi]) {
      streak = 0;
      continue;
    }
    let bonus = 1;
    if (prevIdx === ti - 1) {
      streak++;
      bonus += streak * 2;
    } else {
      streak = 0;
    }
    const prevChar = ti > 0 ? target[ti - 1] : "";
    const isBoundary =
      ti === 0 || prevChar === " " || prevChar === "-" || prevChar === "_";
    if (isBoundary) bonus += 2;
    score += bonus;
    prevIdx = ti;
    qi++;
  }
  return qi === query.length ? score : 0;
}
