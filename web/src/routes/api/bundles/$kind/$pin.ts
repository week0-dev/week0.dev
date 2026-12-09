import { createFileRoute } from "@tanstack/solid-router";
import { isLocal } from "@week0/utils/environment";
import { getEnv } from "~/server/env";
import { presignPublicDownload } from "~/server/r2";

// One entry per `BundleKind` in web/src/lib/bundles/manifest.ts. Keep
// in sync with that file — the discriminator doubles as both an R2 path
// segment and the public API path segment.
const VALID_KINDS = new Set(["jdk", "wpilib"]);

const handler = async ({
  params,
}: {
  params: { kind: string; pin: string };
}) => {
  if (!VALID_KINDS.has(params.kind)) {
    return new Response("unknown bundle kind", { status: 404 });
  }
  if (!/^[a-zA-Z0-9._-]{1,128}$/.test(params.pin)) {
    return new Response("invalid pin", { status: 400 });
  }
  // presignPublicDownload prepends the kind's `bundles/` prefix itself;
  // the R2 binding wants the fully-qualified key (bucket is implicit).
  const relKey = `${params.kind}/${params.pin}/bundle.tar.gz`;
  const absKey = `bundles/${relKey}`;

  if (isLocal(getEnv())) {
    // Local dev: pull from miniflare's R2 emulator (web/.wrangler/state/v3/r2/).
    // The browser gets bytes directly from the Worker — no network, no creds.
    // Seed the local bucket with `just seed-local-r2` before clicking Run.
    const object = await getEnv().R2.get(absKey);
    if (!object) {
      return new Response(
        `bundle ${params.kind}/${params.pin} not in local R2 — run \`just seed-local-r2\``,
        { status: 404 },
      );
    }
    return new Response(object.body, {
      status: 200,
      headers: {
        "content-type": "application/gzip",
        "content-length": String(object.size),
      },
    });
  }

  // Preview + production: 302 to a long-TTL presigned URL so R2 serves the
  // bytes directly.
  const url = await presignPublicDownload("runtime-bundle", relKey);
  return Response.redirect(url, 302);
};

export const Route = createFileRoute("/api/bundles/$kind/$pin")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
