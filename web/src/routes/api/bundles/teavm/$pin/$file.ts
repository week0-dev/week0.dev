import { createFileRoute } from "@tanstack/solid-router";
import { isLocal } from "@week0/utils/environment";
import { getEnv } from "~/server/env";
import { presignPublicDownload } from "~/server/r2";

// Per-file teavm delivery. Mirrors /api/bundles/$kind/$pin for runtime
// bundles (jdk, wpilib), but teavm has three independently-loaded files
// and no benefit to tarball-packing them. Keys live flat at
// `teavm/<pin>/<file>` in the `learn-robotics-dev-storage` bucket —
// uploaded by `upload-teavm`, served from the `teavm-artifact` kind.
const VALID_FILES: Record<string, string> = {
  "compiler.wasm.gz": "application/gzip",
  "compiler.wasm-runtime.js": "application/javascript",
  "compile-classlib-teavm.bin.gz": "application/gzip",
  "runtime-classlib-teavm.bin.gz": "application/gzip",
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
    return new Response("unknown teavm file", { status: 404 });
  }

  const relKey = `${params.pin}/${params.file}`;
  const absKey = `teavm/${relKey}`;

  if (isLocal(getEnv())) {
    const object = await getEnv().R2.get(absKey);
    if (!object) {
      return new Response(
        `teavm/${relKey} not in local R2 — run \`just seed-local-r2\``,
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

  const url = await presignPublicDownload("teavm-artifact", relKey);
  return Response.redirect(url, 302);
};

export const Route = createFileRoute("/api/bundles/teavm/$pin/$file")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
