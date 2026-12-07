// @week0/vfs — the single virtual filesystem shape the project
// agrees on. Monaco, the code-runner store, the TeaVM compiler adapter,
// the replay sink, and the project persistence layer should all speak
// this interface (or a snapshot of it) instead of inventing their own
// Record<string, string> shapes.

export type SourceMap = Record<string, string>;

export type VFSEvent =
  | { type: "write"; path: string }
  | { type: "delete"; path: string }
  | { type: "rename"; from: string; to: string };

export type VFSListener = (event: VFSEvent) => void;

export interface VFS {
  list(): string[];
  has(path: string): boolean;
  read(path: string): string | undefined;
  write(path: string, content: string): void;
  rename(from: string, to: string): void;
  delete(path: string): void;
  /** Immutable snapshot. Mutate the VFS, not the returned object. */
  snapshot(): SourceMap;
  subscribe(listener: VFSListener): () => void;
}

export const MAX_VFS_BYTES = 512 * 1024;
export const MAX_PATH_LENGTH = 500;

export type VFSValidationReason =
  | "not-object"
  | "path-empty"
  | "path-too-long"
  | "value-not-string"
  | "too-large";

export class VFSValidationError extends Error {
  readonly reason: VFSValidationReason;
  constructor(reason: VFSValidationReason, message: string) {
    super(message);
    this.name = "VFSValidationError";
    this.reason = reason;
  }
}

export function validateSourceMap(files: unknown): SourceMap {
  if (files === null || typeof files !== "object" || Array.isArray(files)) {
    throw new VFSValidationError("not-object", "files must be a plain object");
  }
  const out: SourceMap = {};
  for (const [path, value] of Object.entries(
    files as Record<string, unknown>,
  )) {
    if (path.length === 0) {
      throw new VFSValidationError("path-empty", "file path must be non-empty");
    }
    if (path.length > MAX_PATH_LENGTH) {
      throw new VFSValidationError(
        "path-too-long",
        `file path exceeds ${MAX_PATH_LENGTH} characters`,
      );
    }
    if (typeof value !== "string") {
      throw new VFSValidationError(
        "value-not-string",
        `file at '${path}' must be a string`,
      );
    }
    out[path] = value;
  }
  if (JSON.stringify(out).length > MAX_VFS_BYTES) {
    throw new VFSValidationError(
      "too-large",
      `files exceed ${MAX_VFS_BYTES} bytes`,
    );
  }
  return out;
}

export function serializeVFS(vfs: VFS): string {
  return JSON.stringify(vfs.snapshot());
}

export function parseVFSJson(json: string): SourceMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new VFSValidationError("not-object", "files json is not valid JSON");
  }
  return validateSourceMap(parsed);
}

export function createInMemoryVFS(initial: SourceMap = {}): VFS {
  let files: SourceMap = { ...initial };
  const listeners = new Set<VFSListener>();

  function emit(event: VFSEvent) {
    for (const listener of listeners) listener(event);
  }

  return {
    list() {
      return Object.keys(files);
    },
    has(path) {
      return Object.prototype.hasOwnProperty.call(files, path);
    },
    read(path) {
      return files[path];
    },
    write(path, content) {
      files = { ...files, [path]: content };
      emit({ type: "write", path });
    },
    rename(from, to) {
      if (from === to) return;
      if (!Object.prototype.hasOwnProperty.call(files, from)) return;
      if (Object.prototype.hasOwnProperty.call(files, to)) return;
      const next: SourceMap = {};
      for (const [k, v] of Object.entries(files)) {
        if (k === from) next[to] = v;
        else next[k] = v;
      }
      files = next;
      emit({ type: "rename", from, to });
    },
    delete(path) {
      if (!Object.prototype.hasOwnProperty.call(files, path)) return;
      const next: SourceMap = {};
      for (const [k, v] of Object.entries(files)) {
        if (k === path) continue;
        next[k] = v;
      }
      files = next;
      emit({ type: "delete", path });
    },
    snapshot() {
      return { ...files };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
