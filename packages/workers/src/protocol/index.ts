// Protocol primitives: typed channel definitions, correlation-id
// generator, and the Transport abstraction that wraps either a Worker
// or a MessagePort. Consumed by @week0/workers internally and by
// anyone defining a new channel (e.g. a future classfile-parser
// inner).

export type {
  ChannelDef,
  Envelope,
  Event,
  PayloadFor,
  Request,
} from "./channel";
export { defineChannel } from "./channel";
export { nextId } from "./correlation";
export type { MessageHandler, Transport } from "./transport";
export { portTransport } from "./transport";
