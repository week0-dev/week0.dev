// Transport abstraction. Wraps the same shape a Worker and a
// MessagePort both expose: `postMessage(data, transfer?)` outbound,
// `addEventListener("message", ...)` inbound.
//
// Having an abstraction lets us:
//   - unit-test the protocol with a MessageChannel loopback instead
//     of booting a real Worker;
//   - reuse the same WorkerClient against either a Worker (main
//     thread → manager) or a MessagePort (manager → inner, once we
//     wire sub-channels).
//
// Note: DOM's `Worker` and `MessagePort` both match this shape
// structurally, so adapters are literal object spreads.

export type MessageHandler = (data: unknown) => void;

export type Transport = {
  post(data: unknown, transfer?: readonly Transferable[]): void;
  /** Register a message handler. Returns an unsubscribe fn. */
  onMessage(handler: MessageHandler): () => void;
  /** Tear down; no-op for shared ports, terminate for owned workers. */
  dispose(): void;
};

/** Adapter around a Worker or MessagePort. Both expose matching
 *  postMessage + addEventListener surfaces. Dedup them here so
 *  WorkerClient doesn't care which one it's talking to. */
export function portTransport(
  port: Worker | MessagePort,
  opts?: { terminateOnDispose?: boolean },
): Transport {
  const terminateOnDispose = opts?.terminateOnDispose ?? false;
  // MessagePort needs explicit `start()` on receiver side (Workers
  // auto-start). Guard with capability detection.
  if ("start" in port && typeof port.start === "function") {
    port.start();
  }
  return {
    post(data, transfer) {
      if (transfer && transfer.length > 0) {
        // Both Worker.postMessage and MessagePort.postMessage accept
        // a Transferable[] in slot 2; TS types differ slightly so
        // narrow via the shared overload we care about.
        (port.postMessage as (d: unknown, t: readonly Transferable[]) => void)(
          data,
          transfer,
        );
      } else {
        port.postMessage(data);
      }
    },
    onMessage(handler) {
      const listener = (ev: MessageEvent) => handler(ev.data);
      port.addEventListener("message", listener as EventListener);
      return () =>
        port.removeEventListener("message", listener as EventListener);
    },
    dispose() {
      if (terminateOnDispose && "terminate" in port) {
        (port as Worker).terminate();
      } else if ("close" in port && typeof port.close === "function") {
        port.close();
      }
    },
  };
}
