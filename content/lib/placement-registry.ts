// Re-export shim — placement registry lives in
// `@week0/metadata/placement-registry`. The underlying file resolves its
// glob against the real content tree at `content/placement/*.ts`.
export * from "@week0/metadata/placement-registry";
