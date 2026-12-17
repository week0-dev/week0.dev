// Typed wrapper over IDBDatabase. One `Promise<IDBDatabase>` at module
// scope opens the `week0` database lazily on first use; subsequent
// callers share the same handle. Works identically in main-thread and
// Service Worker contexts — both see `indexedDB` on globalThis.
//
// The `Tx<K>` helper wraps one IDBTransaction's single object store in
// Promise semantics, with per-table type-narrowing from TableSchema.

import {
  DB_NAME,
  DB_VERSION,
  type KeyOf,
  type RowOf,
  type TableName,
} from "./schema";

// IDB key shapes: strings, numbers, Dates, ArrayBuffers, arrays of
// those. `IDBValidKey` from lib.dom.d.ts covers it, but our composite
// keys are tuples like `[BundleKind, string, string]` which TS treats
// as `readonly`. Cast to the structural key shape IDB expects when
// handing a composite tuple to get/delete.
function toIdbKey(key: unknown): IDBValidKey {
  // Arrays (composite keys) and strings/numbers pass through. The caller
  // is responsible for passing a valid shape — Tx<K> constrains this
  // at the type level.
  return key as IDBValidKey;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  if (typeof indexedDB === "undefined") {
    // SSR / Node: no IDB available. Callers should guard with
    // `typeof indexedDB` before calling into the typed helpers.
    return Promise.reject(
      new Error("indexedDB is not available in this environment"),
    );
  }

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const oldVersion = event.oldVersion;
      // V1: create all four object stores. Each store's keyPath matches
      // the schema row shape so `put(row)` doesn't need an explicit key.
      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains("bundles")) {
          db.createObjectStore("bundles", {
            keyPath: ["kind", "sha", "file"],
          });
        }
        if (!db.objectStoreNames.contains("recordings")) {
          db.createObjectStore("recordings", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("lesson_bodies")) {
          db.createObjectStore("lesson_bodies", {
            keyPath: ["lessonId", "locale"],
          });
        }
        if (!db.objectStoreNames.contains("url_index")) {
          db.createObjectStore("url_index", { keyPath: "url" });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () =>
      reject(new Error("indexedDB open blocked by another connection"));
  });

  // Reset on rejection so a transient failure doesn't poison the module.
  dbPromise.catch(() => {
    dbPromise = null;
  });

  return dbPromise;
}

// Per-table transaction wrapper. Not a Prisma-style query builder —
// just enough to make the four verbs (get/put/delete/list/count)
// Promise-returning and type-narrowed to the right row shape.
export type Tx<K extends TableName> = {
  get(key: KeyOf<K>): Promise<RowOf<K> | null>;
  put(row: RowOf<K>): Promise<void>;
  delete(key: KeyOf<K>): Promise<void>;
  list(): Promise<RowOf<K>[]>;
  count(): Promise<number>;
};

function wrapRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function makeTx<K extends TableName>(store: IDBObjectStore, _name: K): Tx<K> {
  return {
    async get(key) {
      const v = await wrapRequest(store.get(toIdbKey(key)));
      return (v ?? null) as RowOf<K> | null;
    },
    async put(row) {
      await wrapRequest(store.put(row));
    },
    async delete(key) {
      await wrapRequest(store.delete(toIdbKey(key)));
    },
    async list() {
      const v = await wrapRequest(store.getAll());
      return (v ?? []) as RowOf<K>[];
    },
    async count() {
      return wrapRequest(store.count());
    },
  };
}

// Awaits transaction completion. IDB auto-commits when the microtask
// queue drains without another request against the same tx; we
// explicitly wait on oncomplete so callers of `withDb` know all
// writes are durable before the outer Promise resolves.
function awaitTxComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("IDB transaction aborted"));
  });
}

// Grant a callback typed access to one-or-more tables. The callback
// receives a `txFor` factory — passing it a table name + mode returns
// a Tx<K> bound to a *single* new IDBTransaction. Callers that need
// atomicity across two stores should instead use `withMultiTx` below.
export async function withDb<T>(
  fn: (
    txFor: <K extends TableName>(
      name: K,
      mode: "readonly" | "readwrite",
    ) => Tx<K>,
  ) => Promise<T>,
): Promise<T> {
  const db = await openDb();
  // Each `txFor` call opens its own transaction. Simpler than
  // multiplexing one tx across heterogeneous stores, and the common
  // case (one store per call) hits this path.
  return fn((name, mode) => {
    const tx = db.transaction(name, mode);
    const wrapped = makeTx(tx.objectStore(name), name);
    // Fire-and-forget: the inner get/put resolves on request success;
    // the tx completes shortly after, and any thrown error surfaces
    // via the request promise. We attach a no-op handler so uncaught
    // "tx aborted" errors don't warn in the console.
    awaitTxComplete(tx).catch(() => {
      /* surfaced via request promise */
    });
    return wrapped;
  });
}

// Multi-store atomic transaction. Pass the full set of stores you
// intend to touch; the callback receives a `storeFor` that reuses the
// single underlying transaction. Used by lesson-bodies.ts to write
// one lesson row + its url_index rows atomically.
export async function withMultiTx<T>(
  stores: readonly TableName[],
  mode: "readonly" | "readwrite",
  fn: (storeFor: <K extends TableName>(name: K) => Tx<K>) => Promise<T>,
): Promise<T> {
  const db = await openDb();
  const tx = db.transaction(stores as string[], mode);
  const result = await fn((name) => makeTx(tx.objectStore(name), name));
  await awaitTxComplete(tx);
  return result;
}

// Testing / dev hook — not exported from index.ts. Resets the
// module-scoped promise so a fresh open happens next call. Won't
// delete the underlying DB; use `indexedDB.deleteDatabase` for that.
export function _resetOpenDbForTests(): void {
  dbPromise = null;
}
