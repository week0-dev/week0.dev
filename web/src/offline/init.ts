// App-boot init for `@week0/offline`. Called once from the root route's
// `onMount` - wires the recording fetcher to the TanStack server fn
// and (separately) kicks off background bundle prefetch.
//
// The offline package itself can't import `createServerFn` without
// pulling TanStack Start into every consumer; instead it exposes a
// `setRecordingFetcher()` seam that we populate here.

import type { PresignedRecording } from "@week0/offline/recordings";
import { recordings } from "@week0/offline";
import { getRecording as getRecordingServerFn } from "~/server/handlers/admin/recordings";

let registered = false;

function pickAudioExt(url: string): PresignedRecording["audioExt"] {
  // The server-fn returns a presigned R2 URL whose path carries the
  // audio extension (`audio.webm` / `audio.ogg` / `audio.mp4`). Peel
  // it off so the IDB row records the right mime type.
  const lower = url.toLowerCase();
  if (lower.includes("audio.ogg")) return "ogg";
  if (lower.includes("audio.mp4")) return "mp4";
  return "webm";
}

/**
 * Register the recording fetcher adapter. Safe to call more than once;
 * subsequent calls are no-ops.
 */
export function registerRecordingFetcher(): void {
  if (registered) return;
  registered = true;
  recordings.setRecordingFetcher(async (id: string) => {
    const rec = await getRecordingServerFn({ data: { id } });
    return {
      audioUrl: rec.audioUrl,
      audioExt: pickAudioExt(rec.audioUrl),
      eventsText: rec.eventsText,
      metadataText: rec.metadataText,
    };
  });
}
