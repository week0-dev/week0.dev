// Headless dev panel that renders a `BundleInventory`. No data
// fetching, no context reads, no server-fn imports - props in, JSX
// out. The caller (web/src/routes/dev/bundles.tsx) owns the server fn
// that assembles local + remote state and feeds it here.
//
// Palette-tracking utilities only (see CLAUDE.md theming).

import { For, Show } from "solid-js";
import type {
  BundleInventory,
  BundleKindInventory,
  BundleObject,
} from "./types";

export function BundlesPanel(props: {
  inventory: BundleInventory;
  onRefresh?: () => void;
}) {
  return (
    <div class="flex h-full flex-col">
      <header class="flex items-center justify-between border-b border-background-offset px-6 py-4">
        <div>
          <h2 class="text-xl font-medium text-foreground-primary">Bundles</h2>
          <p class="text-xs text-foreground-muted">
            <code>&lt;kind&gt;/&lt;sha&gt;/&lt;file&gt;</code> in R2; current
            sha per channel in KV. Local column shows miniflare's view; preview
            / prod columns show real Cloudflare state.
          </p>
        </div>
        <Show when={props.onRefresh}>
          {(cb) => (
            <button
              type="button"
              class="rounded border border-background-offset px-3 py-1 text-sm hover:bg-background-offset"
              onClick={() => cb()()}
            >
              Refresh
            </button>
          )}
        </Show>
      </header>
      <div class="flex-1 overflow-auto p-6">
        <Show when={props.inventory.remoteKvError}>
          {(err) => (
            <p class="mb-4 rounded border border-accent-danger/30 bg-accent-danger/5 px-4 py-3 text-xs text-accent-danger">
              Preview / Prod KV: {err()}
            </p>
          )}
        </Show>
        <div class="space-y-6">
          <For each={props.inventory.kinds}>
            {(kind) => (
              <KindCard kind={kind} showLocal={props.inventory.isLocal} />
            )}
          </For>
        </div>
      </div>
    </div>
  );
}

function KindCard(props: { kind: BundleKindInventory; showLocal: boolean }) {
  return (
    <section class="rounded border border-background-offset">
      <header class="border-b border-background-offset px-4 py-3">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-sm font-semibold text-foreground-primary">
              {props.kind.humanName}
            </h3>
            <p class="mt-0.5 text-xs text-foreground-muted">
              {props.kind.humanDescription}
            </p>
          </div>
          <code class="text-[11px] text-foreground-subtle">
            {props.kind.kind}
          </code>
        </div>
        <dl
          classList={{
            "mt-3 grid gap-x-6 text-xs": true,
            "grid-cols-3": props.showLocal,
            "grid-cols-2": !props.showLocal,
          }}
        >
          <Show when={props.showLocal}>
            <ChannelPill
              label="Local (miniflare)"
              sha={props.kind.shas.local ?? null}
            />
          </Show>
          <ChannelPill label="Preview" sha={props.kind.shas.preview} />
          <ChannelPill label="Prod" sha={props.kind.shas.prod} />
        </dl>
      </header>
      <Show when={props.kind.localError}>
        {(err) => (
          <p class="border-b border-background-offset px-4 py-2 text-xs text-accent-danger">
            local: {err()}
          </p>
        )}
      </Show>
      <Show when={props.kind.remoteError}>
        {(err) => (
          <p class="border-b border-background-offset px-4 py-2 text-xs text-accent-danger">
            remote: {err()}
          </p>
        )}
      </Show>
      <Show when={props.showLocal && props.kind.localObjects !== undefined}>
        <ObjectSection
          title="Local R2 (miniflare)"
          objects={props.kind.localObjects ?? []}
          activeSha={props.kind.shas.local ?? null}
          previewSha={props.kind.shas.preview}
          prodSha={props.kind.shas.prod}
        />
      </Show>
      <Show when={props.kind.remoteObjects !== undefined}>
        <ObjectSection
          title="Remote R2 (Cloudflare)"
          objects={props.kind.remoteObjects ?? []}
          activeSha={null}
          previewSha={props.kind.shas.preview}
          prodSha={props.kind.shas.prod}
        />
      </Show>
    </section>
  );
}

function ChannelPill(props: { label: string; sha: string | null }) {
  return (
    <div>
      <dt class="font-medium text-foreground-muted">{props.label}</dt>
      <dd class="font-mono text-foreground-primary">
        <Show
          when={props.sha}
          fallback={<span class="text-foreground-subtle">unset</span>}
        >
          {(sha) => sha()}
        </Show>
      </dd>
    </div>
  );
}

function ObjectSection(props: {
  title: string;
  objects: BundleObject[];
  activeSha: string | null;
  previewSha: string | null;
  prodSha: string | null;
}) {
  return (
    <div>
      <div class="border-b border-background-offset bg-background-offset px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-foreground-muted">
        {props.title}
      </div>
      <Show
        when={props.objects.length > 0}
        fallback={
          <p class="px-4 py-4 text-sm text-foreground-muted">No objects.</p>
        }
      >
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-xs uppercase tracking-wide text-foreground-muted">
              <th class="px-4 py-2 font-medium">Sha</th>
              <th class="px-4 py-2 font-medium">File</th>
              <th class="px-4 py-2 font-medium text-right">Size</th>
              <th class="px-4 py-2 font-medium">Uploaded</th>
              <th class="px-4 py-2 font-medium">Channels</th>
            </tr>
          </thead>
          <tbody>
            <For each={props.objects}>
              {(obj) => (
                <tr class="border-t border-background-offset">
                  <td class="px-4 py-2 font-mono text-xs">{obj.sha}</td>
                  <td class="px-4 py-2 font-mono text-xs">{obj.filename}</td>
                  <td class="px-4 py-2 text-right font-mono text-xs">
                    {formatBytes(obj.size)}
                  </td>
                  <td class="px-4 py-2 text-xs">
                    {formatDate(obj.lastModified)}
                  </td>
                  <td class="px-4 py-2 text-xs">
                    <Show
                      when={
                        props.activeSha !== null && obj.sha === props.activeSha
                      }
                    >
                      <span class="mr-2 rounded bg-diagnostic-success/10 px-1.5 py-0.5 font-medium text-diagnostic-success">
                        local
                      </span>
                    </Show>
                    <Show when={obj.sha === props.previewSha}>
                      <span class="mr-2 rounded bg-background-offset px-1.5 py-0.5 font-medium text-foreground-muted">
                        preview
                      </span>
                    </Show>
                    <Show when={obj.sha === props.prodSha}>
                      <span class="rounded bg-accent-primary/10 px-1.5 py-0.5 font-medium text-accent-primary">
                        prod
                      </span>
                    </Show>
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </Show>
    </div>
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
