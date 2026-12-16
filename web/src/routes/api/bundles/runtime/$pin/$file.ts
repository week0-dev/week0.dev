import { createFileRoute } from "@tanstack/solid-router";
import { isLocal } from "@week0/utils/environment";
import { getEnv } from "~/server/env";
import { presignPublicDownload } from "~/server/r2";

// Per-core ristretto runtime delivery. Mirrors
// /api/bundles/teavm/$pin/$file but the valid files here are the jco
// wasm cores — the JS shim + types live in the same R2 prefix but
// aren't served through this route (they're pulled into the package
// dist/ by `stage-ristretto` at CI time and imported at Vite build
// time). Keys at `runtime/<pin>/<file>` in the
// `learn-robotics-dev-storage` bucket, uploaded by `upload-ristretto`,
// served from the `runtime-cores` kind.
//
// Keep this list in sync with `RUNTIME_WASM_CORES` in
// `packages/bundling/src/catalog.ts` — the publish step validates
// that every core declared there is present in the build output.
const VALID_FILES: Record<string, string> = {
  "runtime.core.wasm": "application/wasm",
  "runtime.core2.wasm": "application/wasm",
  "runtime.core3.wasm": "application/wasm",
  "runtime.conditional-host-import-0.wasm": "application/wasm",
};

const handler = async ({
  params,
}: {
  params: { pin: string; file: string };
}) => {
  if (!/^[a-zA-Z0-9._-]{1,128}$/.test(params.pin)) {
    return new Response("invalid pin", { status: 400 });
  }
  const contentType = VALID_FILES[params.file];
  if (!contentType) {
    return new Response("unknown runtime file", { status: 404 });
  }

  const relKey = `${params.pin}/${params.file}`;
  const absKey = `runtime/${relKey}`;

  if (isLocal(getEnv())) {
    const object = await getEnv().R2.get(absKey);
    if (!object) {
      return new Response(
        `runtime/${relKey} not in local R2 — run \`just seed-local-r2\``,
        { status: 404 },
      );
    }
    return new Response(object.body, {
      status: 200,
      headers: {
        "content-type": contentType,
        "content-length": String(object.size),
      },
    });
  }

  const url = await presignPublicDownload("runtime-cores", relKey);
  return Response.redirect(url, 302);
};

export const Route = createFileRoute("/api/bundles/runtime/$pin/$file")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
