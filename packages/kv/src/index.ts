// Ergonomic root export. Prefer the subpath imports (`@week0/kv/keys`,
// `@week0/kv/worker`, `@week0/kv/rest`) in app code — they keep Node
// and Worker boundaries explicit. Root export re-exports the two sides
// that are safe to use together (keys + worker); callers that need
// `rest` reach for it directly.
export * from "./keys";
export * from "./worker";
