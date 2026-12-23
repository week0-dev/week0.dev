import { createFileRoute } from "@tanstack/solid-router";
import {
  createMemo,
  createResource,
  createSignal,
  For,
  Show,
  Suspense,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useSession } from "@week0/db";
import { TopBar } from "~/components/TopBar/TopBar";
import { content } from "@week0/content";
import { useLocale, useLocalizedHref } from "@week0/i18n/hooks";

export const Route = createFileRoute("/dev/accept-markdown")({
  component: AcceptMarkdownDev,
});

// Thin probe: pick a route, issue `fetch(path, { Accept: 'text/markdown' })`
// against the running server, and render the response. Rows that negotiate
// (root, lessons, faq/privacy/terms) come back as markdown; everything else
// shows whatever the route serves without a markdown sibling - usually 406
// from TanStack's own content negotiation.

type PageEntry = { path: string; label: string; group: string };

// Mirrors the sitemap's PARAGLIDE_PAGES list - kept inline rather than
// shared, since the dev panel's purpose is to make the negotiation surface
// easy to eyeball without coupling to the sitemap route.
const SITE_PAGES: readonly PageEntry[] = [
  { path: "/", label: "Homepage (→ llms.txt)", group: "Site" },
  { path: "/about", label: "About", group: "Site" },
  { path: "/ai-transparency", label: "AI transparency", group: "Site" },
  { path: "/discord", label: "Discord", group: "Site" },
  { path: "/placement", label: "Placement", group: "Site" },
  { path: "/faq", label: "FAQ (has .md sibling)", group: "Site" },
  {
    path: "/privacy-policy",
    label: "Privacy policy (has .md sibling)",
    group: "Site",
  },
  {
    path: "/terms-of-service",
    label: "Terms of service (has .md sibling)",
    group: "Site",
  },
  { path: "/playground", label: "Playground", group: "Site" },
];

function AcceptMarkdownDev() {
  const session = useSession();
  const locale = useLocale();
  const index = createMemo(() => content.index.get(locale()));

  const pages = createMemo<PageEntry[]>(() => {
    const out: PageEntry[] = [...SITE_PAGES];
    for (const unit of index().units) {
      for (const chapter of unit.chapters) {
        for (const lesson of chapter.lessons) {
          out.push({
            path: `/units/${unit.slug}/${chapter.slug}/${lesson.slug}`,
            label: `${unit.title} › ${chapter.title} › ${lesson.title}`,
            group: `Lessons - ${unit.title}`,
          });
        }
      }
    }
    return out;
  });

  const [selectedPath, setSelectedPath] = createSignal("/");

  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl space-y-8 px-6 pt-12 pb-16">
        <header class="space-y-2">
          <h1 class="text-3xl font-semibold tracking-tight">
            Accept-markdown probe
          </h1>
          <p class="text-sm text-foreground-muted">
            Pick a route and see what the server returns when the client sends{" "}
            <code class="rounded bg-background-offset px-1">
              Accept: text/markdown
            </code>
            . Negotiable paths rewrite to their markdown sibling; others pass
            through unchanged.
          </p>
        </header>

        <Show
          when={session()?.isAdmin}
          fallback={
            <p class="text-sm text-foreground-muted">
              Email{" "}
              <a
                href="mailto:contact@kennan.dev"
                class="underline underline-offset-4 hover:text-primary"
              >
                contact@kennan.dev
              </a>{" "}
              for developer access.
            </p>
          }
        >
          <select
            class="w-full rounded border border-background-offset bg-background-offset px-2 py-1.5 text-sm"
            value={selectedPath()}
            onChange={(e) => setSelectedPath(e.currentTarget.value)}
          >
            <For each={groupPages(pages())}>
              {(g) => (
                <optgroup label={g.group}>
                  <For each={g.pages}>
                    {(p) => <option value={p.path}>{p.label}</option>}
                  </For>
                </optgroup>
              )}
            </For>
          </select>

          <Show when={selectedPath()} keyed>
            {(path) => <Probe path={path} />}
          </Show>
        </Show>
      </main>
    </>
  );
}

type ProbeResult = {
  url: string;
  status: number;
  statusText: string;
  contentType: string | null;
  vary: string | null;
  body: string;
  truncated: boolean;
};

const MAX_BODY_CHARS = 4000;

async function probeMarkdown(input: {
  path: string;
  localizeHref: (path: string) => string;
}): Promise<ProbeResult> {
  const url = input.localizeHref(input.path);
  const res = await fetch(url, {
    headers: { Accept: "text/markdown" },
    redirect: "follow",
  });
  const body = await res.text();
  return {
    url,
    status: res.status,
    statusText: res.statusText,
    contentType: res.headers.get("content-type"),
    vary: res.headers.get("vary"),
    body: body.length > MAX_BODY_CHARS ? body.slice(0, MAX_BODY_CHARS) : body,
    truncated: body.length > MAX_BODY_CHARS,
  };
}

function Probe(props: { path: string }) {
  const localizeHref = useLocalizedHref();
  // Nullish source skips the fetcher: probing from inside the Worker
  // hits fetch() with a relative URL and throws `Invalid URL`, which
  // cascades to a `router.stores` null-deref in RootDocument.
  const [result] = createResource(
    () => (isServer ? null : { path: props.path, localizeHref }),
    probeMarkdown,
  );

  return (
    <div class="space-y-3">
      <Suspense
        fallback={
          <p class="text-sm text-foreground-muted">Fetching {props.path}…</p>
        }
      >
        <Show when={result()} keyed>
          {(r) => (
            <>
              <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded border border-background-offset px-4 py-3 text-xs font-mono">
                <dt class="text-foreground-muted">URL</dt>
                <dd>
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    class="underline underline-offset-4 hover:text-primary"
                  >
                    {r.url} ↗
                  </a>
                </dd>
                <dt class="text-foreground-muted">Status</dt>
                <dd>
                  {r.status} {r.statusText}
                </dd>
                <dt class="text-foreground-muted">Content-Type</dt>
                <dd>{r.contentType ?? "(none)"}</dd>
                <dt class="text-foreground-muted">Vary</dt>
                <dd>{r.vary ?? "(none)"}</dd>
              </dl>
              <pre class="overflow-auto rounded border border-background-offset bg-background-offset px-4 py-3 text-xs font-mono whitespace-pre-wrap break-words">
                {r.body || "(empty body)"}
              </pre>
              <Show when={r.truncated}>
                <p class="text-xs text-foreground-muted">
                  Truncated to first {MAX_BODY_CHARS.toLocaleString()}{" "}
                  characters.
                </p>
              </Show>
            </>
          )}
        </Show>
      </Suspense>
    </div>
  );
}

function groupPages(
  pages: readonly PageEntry[],
): { group: string; pages: PageEntry[] }[] {
  const byGroup = new Map<string, PageEntry[]>();
  for (const p of pages) {
    const list = byGroup.get(p.group) ?? [];
    list.push(p);
    byGroup.set(p.group, list);
  }
  return Array.from(byGroup.entries(), ([group, pages]) => ({ group, pages }));
}
