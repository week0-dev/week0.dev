// Re-export shim — real index builder lives in
// `@week0/metadata/index-builder`, which owns the globs that discover
// `/content/units`, `/content/starters`, and `/content/completed-projects`.
// Phase 02 replaces this shim with a thin `/content/lib/index.ts` that
// feeds the glob records directly to `@week0/metadata/registry`.
export * from "@week0/metadata/index-builder";
