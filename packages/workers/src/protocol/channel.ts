// Channel primitive. A Channel is a typed (Request, Event) pair plus a
// stable name string. Each inner worker gets its own Channel; the
// top-level Envelope carries the channel name so a single manager
// worker can host multiple channels without their type unions
// bleeding into each other.
//
// Request = main → worker. Carries a correlation `id` so a reply can
// be addressed back to the caller.
// Event = worker → main. Carries an optional `correlationId`: present
// for direct replies, absent for subscription / stream events (log
// lines, progress ticks, intrinsic channel events).

export type Request<T extends string, P> = {
  readonly id: string;
  readonly type: T;
  readonly payload: P;
};

export type Event<T extends string, P> = {
  readonly correlationId?: string;
  readonly type: T;
  readonly payload: P;
};

/** Envelope the Transport layer actually ships. The `channel` tag lets
 *  one manager worker multiplex multiple logical channels; a receiver
 *  dispatches on `channel` first, then on `req.type` / `evt.type`. */
export type Envelope<R, E> =
  | { readonly kind: "req"; readonly channel: string; readonly req: R }
  | { readonly kind: "evt"; readonly channel: string; readonly evt: E };

/** Identity + phantom types for a channel. The generics are used by
 *  `WorkerClient<R, E>` to constrain `.send` / `.request` / `.on` so
 *  the editor store can't accidentally send a CRDT request through the
 *  code channel. No runtime data is captured — just the name. */
export type ChannelDef<
  R extends Request<string, unknown>,
  E extends Event<string, unknown>,
> = {
  readonly name: string;
  // Phantom generics - never populated at runtime.
  readonly __req?: R;
  readonly __evt?: E;
};

export function defineChannel<
  R extends Request<string, unknown>,
  E extends Event<string, unknown>,
>(name: string): ChannelDef<R, E> {
  return { name };
}

/** Pull the `payload` type out of a Request/Event union by its `type`
 *  discriminant. Powers typed `.send("run", payload)`. */
export type PayloadFor<
  U extends { type: string; payload: unknown },
  T extends U["type"],
> = Extract<U, { type: T }>["payload"];
