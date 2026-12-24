// Single-class facade over the whole bundle pipeline.
//
// What lives here:
//   - URL assembly (`/api/bundles/<kind>/<sha>/<file>`).
//   - IDB-first fetch-through via `@week0/offline/bundles`.
//   - Cross-tab serialization via `navigator.locks` (falls back to the
//     tab-local in-flight dedup offline/bundles already has).
//   - Per-tab in-memory `BundlePreopen` cache so gunzip + parseTar
//     runs once per kind per tab lifetime.
//   - Broadcast on successful IDB write so sibling tabs can refresh UI.
//   - A `toExecutionProviders` adapter that returns the exact `Providers`
//     shape `@week0/execution` consumes, so execution call sites get a
//     one-line migration.
//
// Deliberately redeclares the `Providers`/`Preopen` shape structurally
// to avoid a dep cycle (execution already depends on bundling; bundling
// can't import `Providers` back). TS structural typing makes this
// return value acceptable to execution's outer worker.

import type { BundleKind } from "@week0/kv/keys";
import {
  deleteBundle as offlineDeleteBundle,
  getBundle as offlineGetBundle,
  getBundleFile as offlineGetBundleFile,
  listBundles as offlineListBundles,
  totalBundleBytes as offlineTotalBundleBytes,
} from "@week0/offline/bundles";
import { RUNTIME_GLUE, RUNTIME_WASM_CORES, TEAVM_GLUE } from "./catalog";
import {
  buildPreopenTree,
  gunzip,
  parseTar,
  type BundlePreopen,
  type FsNode,
} from "./tar";

export type { BundlePreopen, FsNode };

export type FetchOpts = {
  priority?: "low" | "high" | "auto";
  onProgress?: (received: number, total: number | null) => void;
  signal?: AbortSignal;
};

export type BundleManifestSource =
  | { kind: "value"; manifest: Record<BundleKind, string> }
  | { kind: "sessionStorage" }
  | { kind: "endpoint"; url?: string };

type Preopen = {
  mountPath: string;
  classpath: string[];
  tree: FsNode;
};

// Structural shape of `@week0/execution`'s `Providers` type. Kept in
// lockstep with `packages/execution/src/core/types.ts:33` - any field
// addition there needs to land here too.
type Providers = {
  teavmWasm: () => Promise<Uint8Array | ArrayBuffer>;
  teavmSdk: () => Promise<Uint8Array | ArrayBuffer>;
  teavmGlueUrl: () => Promise<string>;
  ristrettoGlueUrl: () => Promise<string>;
  ristrettoCoreNames: readonly string[];
  ristrettoCore: (name: string) => Promise<WebAssembly.Module>;
  jdkPreopen: () => Promise<Preopen>;
  libraryPreopens?: () => Promise<readonly Preopen[]>;
};

// Per-kind mount config. Same shape the old `RUNTIME_BUNDLE_SHAPES` in
// `web/src/lib/bundles/index.ts` carried; folded in here so the whole
// "kind → preopen" mapping lives next to the class that consumes it.
type RuntimeShape = {
  mountPath: string;
  classpathJars: readonly string[];
};

const RUNTIME_SHAPES: Record<"jdk" | "practice-field", RuntimeShape> = {
  jdk: {
    mountPath: "/bundles/jdk",
    classpathJars: [],
  },
  "practice-field": {
    mountPath: "/bundles/practice-field",
    classpathJars: ["practice-field.jar"],
  },
};

type PreopenKind = keyof typeof RUNTIME_SHAPES;

function isPreopenKind(kind: BundleKind): kind is PreopenKind {
  return kind === "jdk" || kind === "practice-field";
}

const BUNDLES_CHANNEL = "week0:bundles";

function urlFor(kind: BundleKind, sha: string, file: string): string {
  return `/api/bundles/${encodeURIComponent(kind)}/${encodeURIComponent(sha)}/${encodeURIComponent(file)}`;
}

// Blob URLs for JS glue, keyed by bundle URL. Module-scoped and never
// revoked: entries are content-addressed, so this holds one small blob
// per sha however many providers a worker creates across resets.
const glueUrlCache = new Map<string, Promise<string>>();

export class BundleProvider {
  readonly #source: BundleManifestSource;
  #manifestPromise: Promise<Record<BundleKind, string>> | null = null;
  readonly #preopenCache = new Map<PreopenKind, Promise<BundlePreopen>>();
  readonly #broadcast: BroadcastChannel | null;

  constructor(source: BundleManifestSource) {
    this.#source = source;
    this.#broadcast =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(BUNDLES_CHANNEL)
        : null;
  }

  // --- manifest resolution ------------------------------------------

  #resolveManifest(): Promise<Record<BundleKind, string>> {
    if (this.#manifestPromise) return this.#manifestPromise;
    this.#manifestPromise = (async () => {
      switch (this.#source.kind) {
        case "value":
          return this.#source.manifest;
        case "sessionStorage": {
          const raw = globalThis.sessionStorage?.getItem("week0_bundles");
          if (!raw) {
            throw new Error(
              "BundleProvider: week0_bundles missing from sessionStorage - the __root.tsx SSR injection did not run.",
            );
          }
          return JSON.parse(raw) as Record<BundleKind, string>;
        }
        case "endpoint": {
          const url = this.#source.url ?? "/api/bundles/manifest";
          const resp = await fetch(url);
          if (!resp.ok) {
            throw new Error(
              `BundleProvider: manifest fetch failed: ${resp.status} ${resp.statusText}`,
            );
          }
          return (await resp.json()) as Record<BundleKind, string>;
        }
      }
    })();
    // Drop on failure so a transient network miss doesn't poison every
    // subsequent call.
    this.#manifestPromise.catch(() => {
      this.#manifestPromise = null;
    });
    return this.#manifestPromise;
  }

  async sha(kind: BundleKind): Promise<string> {
    const m = await this.#resolveManifest();
    const sha = m[kind];
    if (!sha) {
      throw new Error(
        `BundleProvider: manifest has no sha for kind="${kind}".`,
      );
    }
    return sha;
  }

  async url(kind: BundleKind, file: string): Promise<string> {
    const sha = await this.sha(kind);
    return urlFor(kind, sha, file);
  }

  /** Sync URL lookup. Only works for `value` + `sessionStorage` sources
   *  where the manifest is resolvable without a network round-trip; the
   *  `endpoint` source throws (use `url()` instead). Convenient for
   *  `<img src>` / `<Model src>` call sites where a Promise is clumsy. */
  urlSync(kind: BundleKind, file: string): string {
    const manifest = this.manifestSync();
    const sha = manifest[kind];
    if (!sha) {
      throw new Error(
        `BundleProvider: manifest has no sha for kind="${kind}".`,
      );
    }
    return urlFor(kind, sha, file);
  }

  /** Sync manifest read. Same source constraints as `urlSync`:
   *  `value` + `sessionStorage` return immediately; `endpoint` throws.
   *  Returns a partial record if called during SSR where
   *  `sessionStorage` is undefined - callers that need total shas
   *  should use `await provider.sha(kind)` instead. */
  manifestSync(): Partial<Record<BundleKind, string>> {
    switch (this.#source.kind) {
      case "value":
        return this.#source.manifest;
      case "sessionStorage": {
        if (typeof sessionStorage === "undefined") return {};
        try {
          const raw = sessionStorage.getItem("week0_bundles");
          if (!raw) return {};
          return JSON.parse(raw) as Partial<Record<BundleKind, string>>;
        } catch {
          return {};
        }
      }
      case "endpoint":
        throw new Error(
          "BundleProvider.manifestSync: endpoint source requires async `url()` / `sha()`.",
        );
    }
  }

  // --- fetch primitives ---------------------------------------------

  async getFile(
    kind: BundleKind,
    file: string,
    opts?: FetchOpts,
  ): Promise<{ bytes: Uint8Array; mime: string }> {
    const sha = await this.sha(kind);
    return this.#withLock(kind, sha, file, async () => {
      const result = await offlineGetBundleFile(kind, sha, file, {
        priority: opts?.priority,
        onProgress: opts?.onProgress,
      });
      this.#announceWrite(kind, sha, file);
      return result;
    });
  }

  async getBundle(kind: BundleKind, opts?: FetchOpts): Promise<Uint8Array> {
    const sha = await this.sha(kind);
    return this.#withLock(kind, sha, "bundle.tar.gz", async () => {
      const bytes = await offlineGetBundle(kind, sha, {
        priority: opts?.priority,
        onProgress: opts?.onProgress,
      });
      this.#announceWrite(kind, sha, "bundle.tar.gz");
      return bytes;
    });
  }

  async precacheBundle(kind: BundleKind, opts?: FetchOpts): Promise<void> {
    await this.getBundle(kind, { priority: "low", ...opts });
  }

  // --- preopen (bundles with a single bundle.tar.gz) ----------------

  async getPreopen(
    kind: PreopenKind,
    opts?: FetchOpts,
  ): Promise<BundlePreopen> {
    const cached = this.#preopenCache.get(kind);
    if (cached) return cached;
    const shape = RUNTIME_SHAPES[kind];
    const p = (async () => {
      const compressed = await this.getBundle(kind, opts);
      const unpacked = await gunzip(compressed);
      const files = parseTar(unpacked);
      const tree = buildPreopenTree(files);
      return {
        mountPath: shape.mountPath,
        classpath: shape.classpathJars.map(
          (jar) => `${shape.mountPath}/${jar}`,
        ),
        tree,
      } satisfies BundlePreopen;
    })();
    this.#preopenCache.set(kind, p);
    p.catch(() => this.#preopenCache.delete(kind));
    return p;
  }

  // --- JS glue --------------------------------------------------------

  /** Fetch a JS module from a bundle and return a URL to `import()`.
   *
   *  A blob URL rather than the bundle URL itself: fetch failures
   *  surface here (retryable, unlike a failed `import()`, which browsers
   *  may cache), and it doesn't rely on the JS content-type surviving
   *  the 302 to R2. The URL is usable from nested workers as long as the
   *  worker that called this stays alive. */
  async glueUrl(kind: BundleKind, file: string): Promise<string> {
    const source = await this.url(kind, file);
    const cached = glueUrlCache.get(source);
    if (cached) return cached;
    const p = (async () => {
      const { bytes } = await this.getFile(kind, file);
      // sourceURL keeps stack traces + DevTools readable.
      return URL.createObjectURL(
        new Blob([bytes as BlobPart, `\n//# sourceURL=${source}\n`], {
          type: "text/javascript",
        }),
      );
    })();
    glueUrlCache.set(source, p);
    p.catch(() => glueUrlCache.delete(source));
    return p;
  }

  // --- execution adapter --------------------------------------------

  toExecutionProviders(opts?: {
    libraries?: readonly BundleKind[];
    onDepsProgress?: FetchOpts["onProgress"];
  }): Providers {
    const onDepsProgress = opts?.onDepsProgress;
    return {
      teavmWasm: async () => {
        // compiler.wasm is stored gzipped (level 9); `loadTeavm()` wants
        // raw wasm bytes. Decompress via DecompressionStream.
        const url = await this.url("teavm", "compiler.wasm.gz");
        const res = await fetch(url);
        if (!res.ok || !res.body) {
          throw new Error(
            `teavm wasm fetch failed: ${res.status} ${res.statusText}`,
          );
        }
        return new Response(
          res.body.pipeThrough(new DecompressionStream("gzip")),
        ).arrayBuffer();
      },
      teavmSdk: async () => {
        const url = await this.url("teavm", "compile-classlib-teavm.bin.gz");
        return fetch(url).then((r) => r.arrayBuffer());
      },
      teavmGlueUrl: () => this.glueUrl("teavm", TEAVM_GLUE),
      ristrettoGlueUrl: () => this.glueUrl("ristretto", RUNTIME_GLUE),
      ristrettoCoreNames: RUNTIME_WASM_CORES,
      ristrettoCore: async (name: string) => {
        const url = await this.url("ristretto", name);
        return WebAssembly.compileStreaming(fetch(url));
      },
      jdkPreopen: () => this.getPreopen("jdk", { onProgress: onDepsProgress }),
      libraryPreopens: opts?.libraries?.length
        ? async () => {
            const libs = opts.libraries!;
            return Promise.all(
              libs.map((k) => {
                if (!isPreopenKind(k)) {
                  throw new Error(
                    `BundleProvider.toExecutionProviders: library kind "${k}" is not a preopen kind.`,
                  );
                }
                return this.getPreopen(k, { onProgress: onDepsProgress });
              }),
            );
          }
        : undefined,
    };
  }

  // --- dev / UI surface ---------------------------------------------

  listCached() {
    return offlineListBundles();
  }

  deleteCached(kind: BundleKind, sha: string): Promise<void> {
    return offlineDeleteBundle(kind, sha);
  }

  totalCachedBytes(): Promise<number> {
    return offlineTotalBundleBytes();
  }

  // --- internals ----------------------------------------------------

  /** Run `fn` under a cross-tab lock keyed by `(kind, sha, file)`.
   *  First caller does the work; concurrent callers in sibling tabs
   *  block until the holder releases, by which point IDB will be
   *  warm and `offlineGetBundleFile` short-circuits. Degrades
   *  gracefully on platforms without `navigator.locks`. */
  async #withLock<T>(
    kind: BundleKind,
    sha: string,
    file: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const locks = (
      globalThis as typeof globalThis & {
        navigator?: { locks?: LockManager };
      }
    ).navigator?.locks;
    if (!locks) return fn();
    const name = `week0:bundle:${kind}:${sha}:${file}`;
    return locks.request(name, fn);
  }

  #announceWrite(kind: BundleKind, sha: string, file: string): void {
    if (!this.#broadcast) return;
    try {
      this.#broadcast.postMessage({ type: "bundle-cached", kind, sha, file });
    } catch {
      // postMessage can throw on closed channels / cloning issues; the
      // write still succeeded, so this is strictly a UI-nicety miss.
    }
  }
}
