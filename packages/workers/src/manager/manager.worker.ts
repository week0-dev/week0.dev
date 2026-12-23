/// <reference lib="webworker" />
// Manager worker entry. Receives Envelope<R,E> messages from the main
// thread, routes by channel name to the matching host, and relays
// events back as Envelopes. Today only the `code` host is registered;
// future channels (classfile parser, CRDT) register sibling hosts
// here.
//
// The manager is intentionally thin - the stateful per-channel logic
// (byte caches, inner-worker lifecycle, correlation routing) lives in
// `manager/<channel>-host.ts`. This file only owns the routing table.

import type { Envelope } from "../protocol";
import type { CodeEvent, CodeRequest } from "../inners/code/protocol";
import { createCodeHost } from "./code-host";

const ctx = self as unknown as DedicatedWorkerGlobalScope;

function postEvt(channel: string, evt: CodeEvent): void {
  const envelope: Envelope<CodeRequest, CodeEvent> = {
    kind: "evt",
    channel,
    evt,
  };
  ctx.postMessage(envelope);
}

const codeHost = createCodeHost({
  emit: (evt) => postEvt("code", evt),
});

ctx.addEventListener(
  "message",
  (event: MessageEvent<Envelope<CodeRequest, CodeEvent>>) => {
    const env = event.data;
    if (!env || env.kind !== "req") return;
    if (env.channel === "code") {
      void codeHost.handleRequest(env.req.id, env.req);
      return;
    }
    // Unknown channel - drop. Future channels register above.
  },
);
