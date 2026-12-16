import { createFileRoute } from "@tanstack/solid-router";
import { createMemo, createSignal, For, Show } from "solid-js";
import { useSession } from "@week0/db";
import { TopBar } from "~/components/TopBar/TopBar";
import { getContentIndex } from "~/lib/content";
import { getLocale } from "~/paraglide/runtime";

export const Route = createFileRoute("/dev/open-graph")({
  component: OpenGraphDev,
});

// Thin inspector: pick a route path, see the OG image the server
// would return for it. All derivation (card kind, title, description)
// happens server-side in `/og/preview.png?path=...` — this component
// is a dropdown bound to an `<img src>` keyed on the path.

type PageEntry = { path: string; label: string; group: string };

function OpenGraphDev() {
  const session = useSession();
  const locale = () => getLocale();
  const index = createMemo(() => getContentIndex(locale()));

  const pages = createMemo<PageEntry[]>(() => {
    const out: PageEntry[] = [{ path: "/", label: "Homepage", group: "Site" }];
    for (const unit of index().units) {
      out.push({
        path: `/units/${unit.slug}`,
        label: unit.title,
        group: "Units",
      });
      for (const chapter of unit.chapters) {
        for (const lesson of chapter.lessons) {
          out.push({
            path: `/units/${unit.slug}/${chapter.slug}/${lesson.slug}`,
            label: `${unit.title} › ${chapter.title} › ${lesson.title}`,
            group: `Lessons — ${unit.title}`,
          });
        }
      }
    }
    return out;
  });

  const [selectedPath, setSelectedPath] = createSignal("/");

  const previewUrl = (path: string) =>
    `/og/preview.png?path=${encodeURIComponent(path)}`;

  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl space-y-8 px-6 pt-12 pb-16">
        <header class="space-y-2">
          <h1 class="text-3xl font-semibold tracking-tight">
            Open Graph preview
          </h1>
          <p class="text-sm text-foreground-muted">
            Pick a route and see the social-card image{" "}
            <code class="rounded bg-background-offset px-1">
              /og/preview.png
            </code>{" "}
            generates for it.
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
            {(path) => <Preview path={path} />}
          </Show>
        </Show>
      </main>
    </>
  );
}

function Preview(props: { path: string }) {
  const src = `/og/preview.png?path=${encodeURIComponent(props.path)}`;
  return (
    <div class="space-y-3">
      <div class="overflow-hidden rounded border border-background-offset">
        <div class="aspect-[1200/630] w-full bg-background-offset">
          <img
            src={src}
            alt={props.path}
            class="h-full w-full object-contain"
          />
        </div>
        <div class="border-t border-background-offset px-4 py-2 text-xs font-mono text-foreground-muted">
          {props.path}
        </div>
      </div>
      <div class="text-xs text-foreground-muted">
        <a
          href={src}
          target="_blank"
          rel="noreferrer"
          class="underline underline-offset-4 hover:text-primary"
        >
          Open raw PNG ↗
        </a>
      </div>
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
