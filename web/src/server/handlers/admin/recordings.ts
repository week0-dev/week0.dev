import { createServerFn } from "@tanstack/solid-start";
import * as v from "valibot";
import { requireAdmin } from "@week0/db/data";
import { storageContentTypeFor, type StorageExtension } from "@week0/replay";
import { getEnv } from "../../env";
import { presignPublicDownload } from "../../r2";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "recordings" });

const RecordingIdSchema = v.pipe(
  v.string(),
  v.regex(/^[a-f0-9]{64}$/, "recording id must be a sha256 hex string"),
);

const RecordingAssetSchema = v.picklist(["events", "audio", "metadata"]);
const AudioExtensionSchema = v.picklist(["webm", "ogg", "mp4"]);

type RecordingAsset = v.InferOutput<typeof RecordingAssetSchema>;

// Keys are stored relative to the bucket root (not the ARTIFACT_KINDS
// prefix - that only applies to the presigning helpers). We write
// directly through the R2 binding, so we build the full key here.
function keyFor(
  id: string,
  asset: RecordingAsset,
  audioExtension: StorageExtension = "webm",
): string {
  if (asset === "audio") return `recordings/${id}/audio.${audioExtension}`;
  const filename = { events: "events.jsonl", metadata: "metadata.json" }[
    asset as "events" | "metadata"
  ];
  return `recordings/${id}/${filename}`;
}

function contentTypeFor(
  asset: RecordingAsset,
  audioExtension: StorageExtension = "webm",
): string {
  switch (asset) {
    case "events":
      return "application/jsonl";
    case "audio":
      return storageContentTypeFor(audioExtension);
    case "metadata":
      return "application/json";
  }
}

// Admin uploads are proxied through the Worker so we never need to configure
// R2 bucket CORS for browser PUTs. The payload is base64-encoded in the
// request body (small overhead; recordings are a few MB at most).
const UploadSchema = v.object({
  id: RecordingIdSchema,
  asset: RecordingAssetSchema,
  base64: v.pipe(v.string(), v.maxLength(200 * 1024 * 1024)),
  /** Required when `asset === "audio"` for new recordings. Defaults to
   *  "webm" for backwards compat with pre-migration admin tools. */
  audioExtension: v.optional(AudioExtensionSchema),
});

export const uploadRecordingAsset = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(UploadSchema, data))
  .handler(async ({ data }) => {
    await requireAdmin();
    const env = getEnv();
    const bytes = base64ToBytes(data.base64);
    const ext = data.audioExtension ?? "webm";
    await env.R2.put(keyFor(data.id, data.asset, ext), bytes, {
      httpMetadata: { contentType: contentTypeFor(data.asset, ext) },
    });
    log.info(
      {
        id: data.id,
        asset: data.asset,
        bytes: bytes.byteLength,
        audioExtension: data.asset === "audio" ? ext : undefined,
      },
      "uploadRecordingAsset",
    );
    return { ok: true as const };
  });

// Read-side proxy: pulls events.jsonl through the Worker (so the browser
// isn't blocked by R2 CORS on the JSON read), and hands back a signed URL
// for the audio (<audio src=…> doesn't require CORS).
const GetRecordingSchema = v.object({ id: RecordingIdSchema });

export type GetRecordingResult = {
  eventsText: string;
  audioUrl: string;
  metadataText: string | null;
};

export const getRecording = createServerFn({ method: "GET" })
  .validator((data: unknown) => v.parse(GetRecordingSchema, data))
  .handler(async ({ data }): Promise<GetRecordingResult> => {
    const env = getEnv();
    // Metadata carries the audio codec extension for post-migration
    // recordings; pre-migration metadata (or none) falls back to webm.
    const metadataObj = await env.R2.get(keyFor(data.id, "metadata"));
    const metadataText = (await metadataObj?.text()) ?? null;
    const ext = parseAudioExtension(metadataText);
    const [eventsObj, audioUrl] = await Promise.all([
      env.R2.get(keyFor(data.id, "events")),
      presignPublicDownload("lesson-recording", `${data.id}/audio.${ext}`),
    ]);
    if (!eventsObj) {
      throw new Error(`recording ${data.id} missing events.jsonl`);
    }
    return {
      eventsText: await eventsObj.text(),
      metadataText,
      audioUrl,
    };
  });

function parseAudioExtension(metadataText: string | null): StorageExtension {
  if (!metadataText) return "webm";
  try {
    const parsed = JSON.parse(metadataText) as { audioExtension?: unknown };
    if (
      parsed.audioExtension === "webm" ||
      parsed.audioExtension === "ogg" ||
      parsed.audioExtension === "mp4"
    ) {
      return parsed.audioExtension;
    }
  } catch {
    // ignore - fall through to default
  }
  return "webm";
}

function base64ToBytes(b64: string): Uint8Array {
  // atob is available in the Workers runtime.
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
