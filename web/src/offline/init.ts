// App-boot init for `@week0/offline`. Called once from the root route's
// `onMount` - wires the recording fetcher to the TanStack server fn
// and (separately) kicks off background bundle prefetch.
//
// The offline package itself can't import `createServerFn` without
// pulling TanStack Start into every consumer; instead it exposes a
// `setRecordingFetcher()` seam that we populate here.

import { recordings } from "@week0/offline";
import { getRecording as getRecordingServerFn } from "~/server/handlers/admin/recordings";

let registered = false;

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
      eventsText: rec.eventsText,
      metadataText: rec.metadataText,
    };
  });
}
