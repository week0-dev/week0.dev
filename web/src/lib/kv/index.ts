// Single entry point for all KV usage. Callers import `kvFor(env)` and
// reach into a typed, feature-scoped wrapper. The raw `env.week0_kv`
// binding must not appear outside this directory — new features that
// need KV add another wrapper module here and extend this factory.

import { OgMetaKv } from "./og-meta";

export { OgMetaKv };

type KvCapable = { readonly week0_kv: KVNamespace };

export function kvFor(env: KvCapable): {
  readonly ogMeta: OgMetaKv;
} {
  return {
    ogMeta: new OgMetaKv(env.week0_kv),
  };
}
