// Content-addressed bundle delivery. One route, four kinds (teavm /
// ristretto / jdk / practice-field), no KV reads on the hot
// path - the `<sha>` segment is the content hash and by construction
// the response bytes are immutable, so we can slap
// `Cache-Control: public, max-age=31536000, immutable` on everything.
//
// The sha is populated client-side from sessionStorage (SSR-injected
// in __root.tsx's loader) or from `/api/bundles/manifest` (for the
// worker-side provider boot). This handler never resolves a channel.
//
// Validation chain per request:
//   1. $kind ∈ BUNDLE_KINDS
//   2. $sha matches /^[a-f0-9]{8,32}$/ (short sha256 range)
//   3. $file matches the per-kind whitelist (defined here; mirrors the
//      catalog in @week0/bundling).
//
// In local dev (`isLocal(env)`) we stream straight from miniflare R2.
// In preview/prod we 302 to a long-TTL presigned URL so R2 serves the
// bytes directly (no Worker proxy for big tarballs).

import { createFileRoute } from "@tanstack/solid-router";
import { isLocal } from "@week0/utils/environment";
import {
  BUNDLE_KINDS,
  BUNDLE_ROOT_PREFIX,
  type BundleKind,
} from "@week0/kv/keys";
import { getEnv } from "~/server/env";
import { presignPublicDownload } from "~/server/r2";

const VALID_KINDS = new Set<string>(BUNDLE_KINDS);

const SHA_RE = /^[a-f0-9]{8,32}$/;

// Filename whitelist per kind. Keep in sync with
// packages/bundling/src/catalog.ts; the publish step validates those
// against build output.
const TEAVM_FILES: Record<string, string> = {
  "compiler.wasm.gz": "application/gzip",
  "compiler.wasm-runtime.js": "application/javascript",
  "compile-classlib-teavm.bin.gz": "application/gzip",
  "runtime-classlib-teavm.bin.gz": "application/gzip",
};

const RISTRETTO_FILES: Record<string, string> = {
  "runtime.js": "application/javascript",
  "runtime.core.wasm": "application/wasm",
  "runtime.core2.wasm": "application/wasm",
  "runtime.core3.wasm": "application/wasm",
  "runtime.conditional-host-import-0.wasm": "application/wasm",
};

const BUNDLE_FILES: Record<string, string> = {
  "bundle.tar.gz": "application/gzip",
};

// Models filenames aren't fixed - authors add FCStd sources freely and
// `generate.py` writes an open-ended `.glb` set. Validation is by
// extension only; the sha path segment is still the primary integrity
// guarantee (bytes are content-addressed, so a bogus filename just
// yields a 404 from R2).
const MODELS_FILE_RE = /^[A-Za-z0-9._-]+\.glb$/;
const MODELS_CONTENT_TYPE = "model/gltf-binary";

function filesForKind(
  kind: BundleKind,
  file: string,
): { contentType: string } | undefined {
  switch (kind) {
    case "teavm": {
      const ct = TEAVM_FILES[file];
      return ct ? { contentType: ct } : undefined;
    }
    case "ristretto": {
      const ct = RISTRETTO_FILES[file];
      return ct ? { contentType: ct } : undefined;
    }
    case "jdk":
    case "practice-field": {
      const ct = BUNDLE_FILES[file];
      return ct ? { contentType: ct } : undefined;
    }
    case "models":
      return MODELS_FILE_RE.test(file)
        ? { contentType: MODELS_CONTENT_TYPE }
        : undefined;
  }
}

const handler = async ({
  params,
}: {
  params: { kind: string; sha: string; file: string };
}) => {
  if (!VALID_KINDS.has(params.kind)) {
    return new Response("unknown bundle kind", { status: 404 });
  }
  if (!SHA_RE.test(params.sha)) {
    return new Response("invalid sha", { status: 400 });
  }
  const resolved = filesForKind(params.kind as BundleKind, params.file);
  if (!resolved) {
    return new Response("unknown bundle file", { status: 404 });
  }
  const { contentType } = resolved;

  // The presigner for the `bundles` ARTIFACT_KIND prepends the
  // `bundles/` prefix from its config, so the caller passes the bare
  // `<kind>/<sha>/<file>` key. Miniflare's `env.R2.get()` goes direct
  // to R2 and needs the full key spelled out.
  const relKey = `${params.kind}/${params.sha}/${params.file}`;
  const absKey = `${BUNDLE_ROOT_PREFIX}/${relKey}`;

  if (isLocal(getEnv())) {
    const object = await getEnv().R2.get(absKey);
    if (!object) {
      return new Response(
        `${absKey} not in local R2 - run \`just bundle-local\``,
        { status: 404 },
      );
    }
    return new Response(object.body, {
      status: 200,
      headers: {
        "content-type": contentType,
        "content-length": String(object.size),
        // Content-addressed by sha → immutable.
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  }

  const url = await presignPublicDownload("bundles", relKey);
  const headers = new Headers({
    location: url,
    "cache-control": "public, max-age=31536000, immutable",
  });
  return new Response(null, { status: 302, headers });
};

export const Route = createFileRoute("/api/bundles/$kind/$sha/$file")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
