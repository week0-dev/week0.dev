// Client-safe surface of @week0/og.
//
// Anything in here can be imported from the browser bundle - it's pure
// data-shaping (image URLs, cache keys, prop types).
// The Satori render pipeline, font loader, and resvg wasm all live
// under `./render` which is explicitly server-only; importing it from
// a client-bound module pulls a multi-MB wasm binary and Node-flavored
// code into the browser.
//
// Rule of thumb: route head()/dev tooling/anything the browser might
// evaluate → import from `@week0/og`. Anything that actually writes a
// PNG → import from `@week0/og/render`.

export { ogCacheKey } from "./cache-key";
export { ogImageUrl } from "./image-url";
export type { OgCardProps } from "./types";
