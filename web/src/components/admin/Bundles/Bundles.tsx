import { createResource, For, Match, Show, Switch } from "solid-js";
import { listBundles, type BundleInventory } from "~/server/bundles";

export function Bundles() {
  const [inv] = createResource(() => listBundles());

  return (
    <div class="flex h-full flex-col">
      <div class="border-b border-background-offset px-6 py-4">
        <h2 class="text-xl font-medium text-foreground-primary">Bundles</h2>
        <p class="text-xs text-foreground-muted">
          Artifacts hosted on R2. Each kind is keyed by{" "}
          <code>&lt;kind&gt;/&lt;sha&gt;/&lt;file&gt;</code>; the mutable
          "current version per channel" state lives in KV (
          <code>bundles:channels:preview</code> and{" "}
          <code>bundles:channels:prod</code>).
        </p>
      </div>
      <div class="flex-1 overflow-auto p-6">
        <Switch>
          <Match when={inv.error}>
            <p class="text-sm text-accent-danger">
              Failed to load: {String(inv.error)}
            </p>
          </Match>
          <Match when={inv.loading}>
            <p class="text-sm text-foreground-muted">Loading…</p>
          </Match>
          <Match when={inv()}>
            {(data) => <BundleKindCards inventory={data()} />}
          </Match>
        </Switch>
      </div>
    </div>
  );
}

function BundleKindCards(props: { inventory: BundleInventory }) {
  return (
    <div class="space-y-6">
      <For each={props.inventory.kinds}>
        {(kind) => <KindSection kind={kind} />}
      </For>
    </div>
  );
}

function KindSection(props: { kind: BundleInventory["kinds"][number] }) {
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
        <dl class="mt-3 grid grid-cols-2 gap-x-6 text-xs">
          <ChannelPill label="Preview" sha={props.kind.previewSha} />
          <ChannelPill label="Prod" sha={props.kind.prodSha} />
        </dl>
      </header>
      <Show when={props.kind.error}>
        <p class="px-4 py-2 text-xs text-accent-danger">{props.kind.error}</p>
      </Show>
      <Show
        when={props.kind.objects.length > 0}
        fallback={
          <p class="px-4 py-4 text-sm text-foreground-muted">No objects.</p>
        }
      >
        <ObjectTable
          objects={props.kind.objects}
          previewSha={props.kind.previewSha}
          prodSha={props.kind.prodSha}
        />
      </Show>
    </section>
  );
}

function ChannelPill(props: { label: string; sha: string | null }) {
  return (
    <>
      <dt class="font-medium text-foreground-muted">{props.label}</dt>
      <dd class="font-mono text-foreground-primary">
        <Show
          when={props.sha}
          fallback={<span class="text-foreground-subtle">unset</span>}
        >
          {(sha) => sha()}
        </Show>
      </dd>
    </>
  );
}

function ObjectTable(props: {
  objects: BundleInventory["kinds"][number]["objects"];
  previewSha: string | null;
  prodSha: string | null;
}) {
  return (
    <table class="w-full text-sm">
      <thead class="bg-background-offset">
        <tr class="text-left text-xs uppercase tracking-wide text-foreground-muted">
          <th class="px-4 py-2 font-medium">Sha</th>
          <th class="px-4 py-2 font-medium">File</th>
          <th class="px-4 py-2 font-medium text-right">Size</th>
          <th class="px-4 py-2 font-medium">Uploaded</th>
          <th class="px-4 py-2 font-medium">Status</th>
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
              <td class="px-4 py-2 text-xs">{formatDate(obj.lastModified)}</td>
              <td class="px-4 py-2 text-xs">
                <Show when={obj.sha === props.prodSha}>
                  <span class="mr-2 rounded bg-accent-primary/10 px-1.5 py-0.5 font-medium text-accent-primary">
                    prod
                  </span>
                </Show>
                <Show
                  when={
                    obj.sha === props.previewSha && obj.sha !== props.prodSha
                  }
                >
                  <span class="rounded bg-background-offset px-1.5 py-0.5 font-medium text-foreground-muted">
                    preview
                  </span>
                </Show>
              </td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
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
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}
