// Internal fetch-and-progress helper. Not exported from index.ts.
// Streams the response body so callers can report progress during
// large bundle downloads. Returns `Uint8Array` so both bundle +
// lesson-asset code paths handle the same shape.

export type FetchProgress = (received: number, total: number | null) => void;

export type FetchThroughOpts = {
  onProgress?: FetchProgress;
  // Network priority hint. "high" for user-initiated fetches,
  // "low" for background prefetch, "auto" for everything else.
  // Passed through to fetch(); modern browsers respect it at the
  // network layer.
  priority?: "low" | "high" | "auto";
  // Caller-owned abort — the in-flight dedup map in bundles.ts /
  // lesson-bodies.ts drops references on abort, so a reissue can
  // start cleanly.
  signal?: AbortSignal;
};

async function readBody(
  resp: Response,
  onProgress: FetchProgress | undefined,
): Promise<Uint8Array> {
  const totalHeader = resp.headers.get("content-length");
  const total = totalHeader ? Number(totalHeader) : null;
  if (!resp.body || !onProgress) {
    return new Uint8Array(await resp.arrayBuffer());
  }
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onProgress(received, total);
  }
  const out = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function fetchThrough(
  url: string,
  opts?: FetchThroughOpts,
): Promise<{ bytes: Uint8Array; mime: string }> {
  // Type-cast is because lib.dom.d.ts hasn't picked up `priority` on
  // `RequestInit` in every TS version we support. The runtime shape is
  // standard across Chromium, Firefox, Safari (as of 17.2).
  const init: RequestInit & { priority?: "low" | "high" | "auto" } = {
    cache: "default",
    signal: opts?.signal,
  };
  if (opts?.priority) {
    init.priority = opts.priority;
  }
  const resp = await fetch(url, init);
  if (!resp.ok) {
    throw new Error(`fetch failed: ${resp.status} for ${url}`);
  }
  const bytes = await readBody(resp, opts?.onProgress);
  const mime = resp.headers.get("content-type") ?? "application/octet-stream";
  return { bytes, mime };
}
