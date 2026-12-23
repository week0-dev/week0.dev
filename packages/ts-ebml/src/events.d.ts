// Minimal shim for the `events@3.3.0` npm polyfill, which ships no
// .d.ts. Scoped to this package so dropping `@types/node` doesn't
// leave EBMLReader's `extends EventEmitter` typed as `any`. Mirrors
// only the subset the Reader uses - `addListener` is what the 9
// override overloads at the bottom of EBMLReader.ts extend.
declare module "events" {
  type Listener = (...args: unknown[]) => void;
  export class EventEmitter {
    constructor();
    emit(event: string, ...args: unknown[]): boolean;
    on(event: string, listener: Listener): this;
    addListener(event: string, listener: Listener): this;
    removeListener(event: string, listener: Listener): this;
  }
}

// `matroska-schema`, `ebml`, and `ebml-block` are vendored JS-only
// deps with no bundled .d.ts. Declaring them here keeps noImplicitAny
// happy without pulling @types/* for libs that don't have them on DT.
declare module "matroska-schema";
declare module "ebml";
declare module "ebml-block";
