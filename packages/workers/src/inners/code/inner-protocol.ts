// Private manager ↔ inner protocol. Not Envelope-wrapped - the inner
// doesn't know about channels. The manager translates this raw shape
// to/from channel-tagged Envelopes before relaying to the main thread.
//
// `requestId` is echoed on the matching reply event so the manager
// can set `correlationId` on the Envelope it posts back.

import type { FsNode, Preopen } from "@week0/execution";
import type { CodeEvent } from "./protocol";

export type InnerInit = {
  readonly kind: "init";
  readonly teavmWasm: ArrayBuffer;
  readonly teavmSdk: ArrayBuffer;
  readonly teavmGlueUrl: string;
  readonly ristrettoGlueUrl: string;
  readonly ristrettoModules: Record<string, WebAssembly.Module>;
  readonly jdk: { mountPath: string; classpath: string[]; tree: FsNode };
  readonly libraries: readonly Preopen[];
};

export type InnerTask =
  | {
      readonly kind: "run";
      readonly requestId: string;
      readonly files: Record<string, string>;
      readonly activeFile?: string;
    }
  | {
      readonly kind: "compile";
      readonly files: Record<string, string>;
      readonly activeFile?: string;
    }
  | { readonly kind: "stdin"; readonly bytes: Uint8Array }
  | { readonly kind: "stdin-close" };

/** Raw event the inner posts. The manager picks these up, decides
 *  whether to attach a correlation id (based on the active run's
 *  requestId for terminal events), and wraps in an Envelope. */
export type InnerEvent =
  | { readonly kind: "ready" }
  | { readonly kind: "deps-ready" }
  | { readonly kind: "event"; readonly evt: CodeEvent };

export type InnerIn = InnerInit | InnerTask;
export type InnerOut = InnerEvent;
