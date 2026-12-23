// Main-thread client for a single channel. Stores import this and
// get typed `.send` / `.request` / `.on` instead of hand-rolling
// `postMessage` + `addEventListener` dispatch.
//
// Lifetime: one client per logical channel the main thread talks to.
// A single Transport (Worker or MessagePort) can carry many channels;
// pass the same transport into multiple `WorkerClient` instances with
// different `ChannelDef`s and the Envelope's `channel` tag routes
// messages correctly.

import type {
  ChannelDef,
  Envelope,
  Event,
  PayloadFor,
  Request,
  Transport,
} from "../protocol";
import { nextId } from "../protocol";

type PendingRequest = {
  readonly expect: string;
  readonly resolve: (payload: unknown) => void;
  readonly reject: (err: Error) => void;
};

export class WorkerClient<
  R extends Request<string, unknown>,
  E extends Event<string, unknown>,
> {
  readonly #transport: Transport;
  readonly #channel: ChannelDef<R, E>;
  readonly #pending = new Map<string, PendingRequest>();
  readonly #subscribers = new Map<string, Set<(payload: unknown) => void>>();
  readonly #unsubscribeTransport: () => void;
  #disposed = false;

  constructor(transport: Transport, channel: ChannelDef<R, E>) {
    this.#transport = transport;
    this.#channel = channel;
    this.#unsubscribeTransport = transport.onMessage((data) =>
      this.#dispatch(data),
    );
  }

  /** Fire-and-forget. Returns the generated correlation id in case the
   *  caller wants to track it later (e.g. route a stop-request back to
   *  the original run). */
  send<T extends R["type"]>(
    type: T,
    payload: PayloadFor<R, T>,
    transfer?: readonly Transferable[],
  ): string {
    this.#ensureAlive();
    const id = nextId();
    const req = { id, type, payload } satisfies Request<T, PayloadFor<R, T>>;
    const envelope: Envelope<R, E> = {
      kind: "req",
      channel: this.#channel.name,
      req: req as unknown as R,
    };
    this.#transport.post(envelope, transfer);
    return id;
  }

  /** Request + wait for a specific reply event kind. The worker must
   *  emit an event of kind `expect` whose `correlationId` matches the
   *  request id; any `error` event with matching correlation id
   *  rejects the promise. */
  request<T extends R["type"], K extends E["type"]>(
    type: T,
    payload: PayloadFor<R, T>,
    expect: K,
    transfer?: readonly Transferable[],
  ): Promise<PayloadFor<E, K>> {
    this.#ensureAlive();
    const id = nextId();
    return new Promise<PayloadFor<E, K>>((resolve, reject) => {
      this.#pending.set(id, {
        expect,
        resolve: resolve as (payload: unknown) => void,
        reject,
      });
      const req = { id, type, payload } satisfies Request<T, PayloadFor<R, T>>;
      const envelope: Envelope<R, E> = {
        kind: "req",
        channel: this.#channel.name,
        req: req as unknown as R,
      };
      this.#transport.post(envelope, transfer);
    });
  }

  /** Subscribe to streaming events (log, diagnostics, progress, etc.).
   *  Events with a `correlationId` matching a pending request are NOT
   *  delivered here — they resolve the request's promise instead.
   *  Returns an unsubscribe fn. */
  on<K extends E["type"]>(
    type: K,
    handler: (payload: PayloadFor<E, K>) => void,
  ): () => void {
    this.#ensureAlive();
    let set = this.#subscribers.get(type);
    if (!set) {
      set = new Set();
      this.#subscribers.set(type, set);
    }
    const typedHandler = handler as (payload: unknown) => void;
    set.add(typedHandler);
    return () => {
      set?.delete(typedHandler);
    };
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#unsubscribeTransport();
    for (const p of this.#pending.values()) {
      p.reject(new Error("WorkerClient disposed before reply"));
    }
    this.#pending.clear();
    this.#subscribers.clear();
  }

  #dispatch(data: unknown): void {
    if (!isEnvelope(data)) return;
    if (data.channel !== this.#channel.name) return;
    if (data.kind !== "evt") return;
    const evt = data.evt as E;

    // Correlation-id path takes precedence: resolve the awaiting
    // request, don't ALSO fan out to subscribers. Keeps request/
    // response and streams in separate lanes.
    if (evt.correlationId !== undefined) {
      const pending = this.#pending.get(evt.correlationId);
      if (pending) {
        this.#pending.delete(evt.correlationId);
        if (evt.type === "error") {
          const msg = (evt.payload as { message?: string } | undefined)
            ?.message;
          pending.reject(new Error(msg ?? "worker error"));
        } else if (evt.type === pending.expect) {
          pending.resolve(evt.payload);
        } else {
          // Unexpected reply type; reject so the caller sees a clear
          // protocol mismatch rather than hanging forever.
          pending.reject(
            new Error(
              `WorkerClient: expected "${pending.expect}" reply for request ${evt.correlationId}, got "${evt.type}"`,
            ),
          );
        }
        return;
      }
    }

    const subs = this.#subscribers.get(evt.type);
    if (!subs) return;
    for (const handler of subs) {
      handler(evt.payload);
    }
  }

  #ensureAlive(): void {
    if (this.#disposed) {
      throw new Error("WorkerClient has been disposed");
    }
  }
}

function isEnvelope(
  data: unknown,
): data is Envelope<Request<string, unknown>, Event<string, unknown>> {
  if (typeof data !== "object" || data === null) return false;
  const r = data as { kind?: unknown; channel?: unknown };
  return (
    (r.kind === "req" || r.kind === "evt") && typeof r.channel === "string"
  );
}
