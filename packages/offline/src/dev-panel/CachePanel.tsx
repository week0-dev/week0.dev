// Headless dev panel that reads the four IDB tables and renders one
// collapsible section per table. Unlike the bundles panel, this one
// does its own I/O - the data is right there in `indexedDB` and
// there's no app-side plumbing to inject. Still props-in (for the
// locale, which the panel uses to label lesson_bodies rows) / JSX-out.
//
// Browser-only. Guarded by `typeof indexedDB` so an accidental SSR
// import renders an empty shell instead of throwing.

import {
  createEffect,
  createResource,
  createSignal,
  For,
  Match,
  Show,
  Switch,
} from "solid-js";
import type { BundleKind } from "@week0/kv/keys";
import * as bundles from "../bundles";
import * as lessonBodies from "../lesson-bodies";
import * as recordings from "../recordings";
import * as urlIndex from "../url-index";
import type { UrlIndexRow } from "../schema";

type Totals = {
  bundlesCount: number;
  bundlesBytes: number;
  recordingsCount: number;
  recordingsBytes: number;
  lessonBodiesCount: number;
  lessonBodiesBytes: number;
  urlIndexCount: number;
};

export function CachePanel(props: { onRefresh?: () => void }) {
  const [reloadKey, setReloadKey] = createSignal(0);

  function reload() {
    setReloadKey((k) => k + 1);
    props.onRefresh?.();
  }

  return (
    <div class="flex h-full flex-col">
      <header class="flex items-center justify-between border-b border-background-offset px-6 py-4">
        <div>
          <h2 class="text-xl font-medium text-foreground-primary">
            Local IndexedDB cache
          </h2>
          <p class="text-xs text-foreground-muted">
            All four <code>@week0/offline</code> tables. One row per{" "}
            <code>(kind, sha, file)</code> for bundles, per{" "}
            <code>(lessonId, locale)</code> for bodies, per id for recordings,
            and per URL for the lookup index.
          </p>
        </div>
        <button
          type="button"
          class="rounded border border-background-offset px-3 py-1 text-sm hover:bg-background-offset"
          onClick={reload}
        >
          Refresh
        </button>
      </header>
      <Show
        when={typeof indexedDB !== "undefined"}
        fallback={
          <p class="p-6 text-sm text-foreground-muted">
            IndexedDB is not available in this environment.
          </p>
        }
      >
        <div class="flex-1 overflow-auto p-6 space-y-6">
          <TotalsRow key={reloadKey()} />
          <BundlesSection key={reloadKey()} onChange={reload} />
          <RecordingsSection key={reloadKey()} onChange={reload} />
          <LessonBodiesSection key={reloadKey()} onChange={reload} />
          <UrlIndexSection key={reloadKey()} />
        </div>
      </Show>
    </div>
  );
}

function TotalsRow(props: { key: number }) {
  const [totals] = createResource(
    () => props.key,
    async (): Promise<Totals> => {
      const [bList, rList, lList, uList] = await Promise.all([
        bundles.listBundles(),
        recordings.listRecordings(),
        lessonBodies.listCachedLessons(),
        urlIndex.list(),
      ]);
      return {
        bundlesCount: bList.length,
        bundlesBytes: bList.reduce((s, r) => s + r.sizeBytes, 0),
        recordingsCount: rList.length,
        recordingsBytes: rList.reduce((s, r) => s + r.sizeBytes, 0),
        lessonBodiesCount: lList.length,
        lessonBodiesBytes: lList.reduce((s, r) => s + r.sizeBytes, 0),
        urlIndexCount: uList.length,
      };
    },
  );
  return (
    <Show when={totals()}>
      {(t) => (
        <section class="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile
            label="Bundles"
            count={t().bundlesCount}
            bytes={t().bundlesBytes}
          />
          <StatTile
            label="Recordings"
            count={t().recordingsCount}
            bytes={t().recordingsBytes}
          />
          <StatTile
            label="Lesson bodies"
            count={t().lessonBodiesCount}
            bytes={t().lessonBodiesBytes}
          />
          <StatTile label="URL index" count={t().urlIndexCount} />
        </section>
      )}
    </Show>
  );
}

function StatTile(props: { label: string; count: number; bytes?: number }) {
  return (
    <div class="rounded border border-background-offset px-4 py-3">
      <div class="text-xs font-medium text-foreground-muted">{props.label}</div>
      <div class="mt-1 font-mono text-lg text-foreground-primary">
        {props.count}
      </div>
      <Show when={props.bytes !== undefined}>
        <div class="font-mono text-xs text-foreground-subtle">
          {formatBytes(props.bytes!)}
        </div>
      </Show>
    </div>
  );
}

function BundlesSection(props: { key: number; onChange: () => void }) {
  const [rows] = createResource(
    () => props.key,
    () => bundles.listBundles(),
  );
  return (
    <TableSection
      title="bundles"
      description="Content-addressed binary blobs by (kind, sha, file). Backs @week0/execution's providers."
      resource={rows}
      columns={["kind", "sha", "file", "size"]}
      renderRow={(row) => (
        <>
          <td class="px-4 py-2 font-mono text-xs">{row.kind}</td>
          <td class="px-4 py-2 font-mono text-xs">{row.sha}</td>
          <td class="px-4 py-2 font-mono text-xs">{row.file}</td>
          <td class="px-4 py-2 text-right font-mono text-xs">
            {formatBytes(row.sizeBytes)}
          </td>
          <td class="px-4 py-2 text-right">
            <RowDelete
              onClick={async () => {
                await bundles.deleteBundle(row.kind as BundleKind, row.sha);
                props.onChange();
              }}
            />
          </td>
        </>
      )}
    />
  );
}

function RecordingsSection(props: { key: number; onChange: () => void }) {
  const [rows] = createResource(
    () => props.key,
    () => recordings.listRecordings(),
  );
  return (
    <TableSection
      title="recordings"
      description="Admin-authored audio + JSONL events per recording id. Reconstructed by `offline.recordings.getRecording(id)`."
      resource={rows}
      columns={["id", "stored", "size"]}
      renderRow={(row) => (
        <>
          <td class="px-4 py-2 font-mono text-xs">{row.id}</td>
          <td class="px-4 py-2 text-xs">
            {formatDate(new Date(row.storedAt).toISOString())}
          </td>
          <td class="px-4 py-2 text-right font-mono text-xs">
            {formatBytes(row.sizeBytes)}
          </td>
          <td class="px-4 py-2 text-right">
            <RowDelete
              onClick={async () => {
                await recordings.deleteRecording(row.id);
                props.onChange();
              }}
            />
          </td>
        </>
      )}
    />
  );
}

function LessonBodiesSection(props: { key: number; onChange: () => void }) {
  const [rows] = createResource(
    () => props.key,
    () => lessonBodies.listCachedLessons(),
  );
  return (
    <TableSection
      title="lesson_bodies"
      description="One row per (lessonId, locale) packing the body chunk + deferred chunks + binary assets."
      resource={rows}
      columns={["lesson", "locale", "stored", "size"]}
      renderRow={(row) => (
        <>
          <td class="px-4 py-2 font-mono text-xs">{row.lessonId}</td>
          <td class="px-4 py-2 font-mono text-xs">{row.locale}</td>
          <td class="px-4 py-2 text-xs">
            {formatDate(new Date(row.storedAt).toISOString())}
          </td>
          <td class="px-4 py-2 text-right font-mono text-xs">
            {formatBytes(row.sizeBytes)}
          </td>
          <td class="px-4 py-2 text-right">
            <RowDelete
              onClick={async () => {
                await lessonBodies.deleteLessonBody(row.lessonId, row.locale);
                props.onChange();
              }}
            />
          </td>
        </>
      )}
    />
  );
}

function UrlIndexSection(props: { key: number }) {
  const [rows] = createResource(
    () => props.key,
    () => urlIndex.list(),
  );
  return (
    <TableSection
      title="url_index"
      description="Secondary store the SW uses to point-lookup a URL to the lesson_bodies row that owns its bytes."
      resource={rows}
      columns={["url", "lesson", "locale", "category", "mime"]}
      renderRow={(row: UrlIndexRow) => (
        <>
          <td class="px-4 py-2 font-mono text-xs break-all">{row.url}</td>
          <td class="px-4 py-2 font-mono text-xs">{row.lessonId}</td>
          <td class="px-4 py-2 font-mono text-xs">{row.locale}</td>
          <td class="px-4 py-2 font-mono text-xs">{row.category}</td>
          <td class="px-4 py-2 font-mono text-xs">{row.mime}</td>
          <td />
        </>
      )}
    />
  );
}

function TableSection<T>(props: {
  title: string;
  description: string;
  resource: ReturnType<typeof createResource<T[]>>[0];
  columns: readonly string[];
  renderRow: (row: T) => ReturnType<typeof For>;
}) {
  const [expanded, setExpanded] = createSignal(true);
  // Default collapsed if there are no rows - keeps the tree quiet on fresh DBs.
  createEffect(() => {
    const data = props.resource();
    if (data && data.length === 0) setExpanded(false);
  });

  return (
    <section class="rounded border border-background-offset">
      <header
        class="flex cursor-pointer items-center justify-between px-4 py-3 hover:bg-background-offset"
        onClick={() => setExpanded((e) => !e)}
      >
        <div class="flex items-center gap-3">
          <span class="font-mono text-xs text-foreground-subtle">
            {expanded() ? "▼" : "▶"}
          </span>
          <div>
            <h3 class="text-sm font-semibold text-foreground-primary">
              {props.title}
            </h3>
            <p class="mt-0.5 text-xs text-foreground-muted">
              {props.description}
            </p>
          </div>
        </div>
        <span class="font-mono text-xs text-foreground-muted">
          {props.resource()?.length ?? "…"} rows
        </span>
      </header>
      <Show when={expanded()}>
        <div class="border-t border-background-offset">
          <Switch>
            <Match when={props.resource.loading}>
              <p class="px-4 py-4 text-sm text-foreground-muted">Loading…</p>
            </Match>
            <Match when={props.resource.error}>
              <p class="px-4 py-4 text-sm text-accent-danger">
                Failed: {String(props.resource.error)}
              </p>
            </Match>
            <Match when={(props.resource() ?? []).length === 0}>
              <p class="px-4 py-4 text-sm text-foreground-muted">(empty)</p>
            </Match>
            <Match when={true}>
              <table class="w-full text-sm">
                <thead class="bg-background-offset">
                  <tr class="text-left text-xs uppercase tracking-wide text-foreground-muted">
                    <For each={props.columns}>
                      {(col) => <th class="px-4 py-2 font-medium">{col}</th>}
                    </For>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  <For each={props.resource() ?? []}>
                    {(row) => (
                      <tr class="border-t border-background-offset">
                        {props.renderRow(row)}
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </Match>
          </Switch>
        </div>
      </Show>
    </section>
  );
}

function RowDelete(props: { onClick: () => void }) {
  return (
    <button
      type="button"
      class="rounded px-2 py-0.5 text-xs text-accent-danger hover:bg-accent-danger/10"
      onClick={props.onClick}
    >
      Delete
    </button>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDate(iso?: string): string {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}
