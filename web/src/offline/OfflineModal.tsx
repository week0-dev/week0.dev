import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { Portal } from "solid-js/web";
import { useRouter } from "@tanstack/solid-router";
import { AiOutlineClose } from "solid-icons/ai/AiOutlineClose";
import { AiOutlineCloudDownload } from "solid-icons/ai/AiOutlineCloudDownload";
import { AiOutlineMobile } from "solid-icons/ai/AiOutlineMobile";
import { logger } from "~/lib/logger";
import { prefetchAll, prefetchUnit, type PrefetchProgress } from "./prefetcher";
import { createUnitDownloadedStatus } from "./status";
import {
  formatBytes,
  loadSizeManifest,
  type LessonSizeManifest,
  type UnitSizeEntry,
} from "./size-manifest";
import {
  canPrompt,
  firePrompt,
  isInstalled,
  isIOSStandaloneCapable,
} from "./install-prompt-store";

const log = logger.child({ scope: "offline.modal" });

export function OfflineModal(props: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [manifest, setManifest] = createSignal<LessonSizeManifest | undefined>(
    undefined,
  );
  const [overall, setOverall] = createSignal<PrefetchProgress | null>(null);
  const [busy, setBusy] = createSignal<null | "all" | string>(null);

  onMount(async () => {
    try {
      setManifest(await loadSizeManifest());
    } catch (err) {
      log.warn({ err }, "modal: load size manifest failed");
    }
  });

  // Close on Escape
  createEffect(() => {
    if (!props.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  const totalBytes = createMemo(() => manifest()?.total ?? 0);

  async function onDownloadAll() {
    if (busy()) return;
    setBusy("all");
    log.info("modal: Download all clicked");
    try {
      await prefetchAll(router, (p) => setOverall(p));
    } finally {
      setBusy(null);
      setOverall(null);
    }
  }

  async function onDownloadUnit(unitSlug: string) {
    if (busy()) return;
    setBusy(unitSlug);
    log.info({ unitSlug }, "modal: unit download clicked");
    try {
      await prefetchUnit(router, unitSlug, (p) => setOverall(p));
    } finally {
      setBusy(null);
      setOverall(null);
    }
  }

  async function onInstall() {
    const outcome = await firePrompt();
    log.info({ outcome }, "modal: install outcome");
  }

  return (
    <Show when={props.open}>
      <Portal>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Offline access"
          class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:items-center"
          style={{ "background-color": "rgba(0, 0, 0, 0.6)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) props.onClose();
          }}
        >
          <div
            class="relative w-full max-w-2xl rounded-lg border border-background-offset bg-background"
            style={{
              "box-shadow":
                "0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 10px 20px -5px rgba(0, 0, 0, 0.4)",
            }}
          >
            <div class="flex items-center justify-between border-b border-background-offset px-5 py-3">
              <h2 class="text-sm font-semibold tracking-tight">
                Offline access
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={props.onClose}
                class="rounded p-1 text-foreground-muted hover:bg-background-offset hover:text-foreground"
              >
                <AiOutlineClose />
              </button>
            </div>

            <div class="grid grid-cols-1 gap-0 sm:grid-cols-2">
              <section class="border-background-offset p-5 sm:border-r">
                <h3 class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                  <AiOutlineCloudDownload /> Download all lessons
                </h3>
                <p class="mt-2 text-sm text-foreground-muted">
                  Cache every lesson so you can learn offline. Runs in the
                  background.
                </p>
                <p class="mt-2 font-mono text-xs text-foreground-muted">
                  <Show when={totalBytes() > 0} fallback="— MB">
                    {formatBytes(totalBytes())}
                  </Show>
                </p>
                <button
                  type="button"
                  onClick={onDownloadAll}
                  disabled={busy() !== null}
                  class="mt-3 w-full rounded-md bg-primary px-3 py-2 text-xs font-medium text-background shadow-sm transition-all hover:bg-primary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Show when={busy() === "all"} fallback="Download all lessons">
                    Downloading…
                  </Show>
                </button>
              </section>

              <section class="p-5">
                <h3 class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                  <AiOutlineMobile /> Add to homescreen
                </h3>
                <p class="mt-2 text-sm text-foreground-muted">
                  Install week0.dev as a Progressive Web App for a one-tap
                  launcher icon. Make sure to download any lessons you want to
                  take without internet.{" "}
                  <a
                    href="https://web.dev/progressive-web-apps/"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="underline underline-offset-4 hover:text-foreground"
                  >
                    What's a PWA?
                  </a>
                </p>
                <Show
                  when={!isInstalled()}
                  fallback={
                    <p class="mt-3 text-xs text-foreground-muted">
                      Already installed.
                    </p>
                  }
                >
                  <Show
                    when={canPrompt()}
                    fallback={
                      <Show
                        when={isIOSStandaloneCapable()}
                        fallback={
                          <p class="mt-3 text-xs text-foreground-muted">
                            Your browser will offer an install option when it's
                            ready.
                          </p>
                        }
                      >
                        <p class="mt-3 text-xs text-foreground-muted">
                          On iOS: tap the Share button, then{" "}
                          <span class="font-medium text-foreground">
                            Add to Home Screen
                          </span>
                          .
                        </p>
                      </Show>
                    }
                  >
                    <button
                      type="button"
                      onClick={onInstall}
                      class="mt-3 w-full rounded-md border border-background-offset px-3 py-2 text-xs font-medium hover:bg-background-offset"
                    >
                      Install
                    </button>
                  </Show>
                </Show>
              </section>
            </div>

            <Show when={overall()}>
              {(p) => (
                <div class="border-t border-background-offset px-5 py-3">
                  <div class="flex items-center justify-between text-xs">
                    <span class="text-foreground-muted">Downloading…</span>
                    <span class="font-mono">
                      {p().completed} / {p().total}
                    </span>
                  </div>
                  <div
                    class="mt-2 h-1.5 overflow-hidden rounded-full bg-background-offset"
                    role="progressbar"
                    aria-valuenow={p().completed}
                    aria-valuemin="0"
                    aria-valuemax={p().total}
                  >
                    <div
                      class="h-full bg-primary transition-all"
                      style={{
                        width: `${
                          p().total > 0 ? (p().completed / p().total) * 100 : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </Show>

            <section class="border-t border-background-offset px-5 py-3">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                Units
              </h3>
              <ul class="mt-2 flex flex-col divide-y divide-app-border">
                <For each={manifest()?.units ?? []}>
                  {(unit) => (
                    <UnitRow
                      unit={unit}
                      busy={busy() === unit.slug}
                      disabled={busy() !== null}
                      onDownload={() => onDownloadUnit(unit.slug)}
                    />
                  )}
                </For>
                <Show when={(manifest()?.units ?? []).length === 0}>
                  <li class="py-2 text-xs text-foreground-muted">
                    Size manifest not available (run a production build).
                  </li>
                </Show>
              </ul>
            </section>
          </div>
        </div>
      </Portal>
    </Show>
  );
}

function UnitRow(props: {
  unit: UnitSizeEntry;
  busy: boolean;
  disabled: boolean;
  onDownload: () => void;
}) {
  const status = createUnitDownloadedStatus(() => props.unit.slug);
  const indicator = () => {
    const s = status().state;
    if (s === "all") return "✓";
    if (s === "partial") return "◐";
    return "○";
  };
  return (
    <li class="flex items-center gap-3 py-2 text-sm">
      <span
        class="w-4 shrink-0 text-center font-mono"
        classList={{
          "text-diagnostic-success": status().state === "all",
          "text-foreground-muted": status().state === "partial",
          "text-foreground-subtle": status().state === "none",
        }}
        aria-hidden="true"
      >
        {indicator()}
      </span>
      <span class="min-w-0 flex-1 truncate">{props.unit.slug}</span>
      <span class="shrink-0 font-mono text-xs text-foreground-muted">
        {formatBytes(props.unit.total)}
      </span>
      <button
        type="button"
        onClick={props.onDownload}
        disabled={props.disabled || status().state === "all"}
        class="shrink-0 rounded border border-background-offset px-2 py-1 text-xs hover:bg-background-offset disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Show
          when={props.busy}
          fallback={status().state === "all" ? "Cached" : "Download"}
        >
          …
        </Show>
      </button>
    </li>
  );
}
