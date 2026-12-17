// Client-safe surface of @week0/og.
//
// Anything in here can be imported from the browser bundle - it's pure
// data-shaping (cache key derivation, prop types, template version).
// The Satori render pipeline, font loader, and resvg wasm all live
// under `./render` which is explicitly server-only; importing it from
// a client-bound module pulls a multi-MB wasm binary and Node-flavored
// code into the browser.
//
// Rule of thumb: route head()/dev tooling/anything the browser might
// evaluate → import from `@week0/og`. Anything that actually writes a
// PNG → import from `@week0/og/render`.

export { ogCacheKey, ogImageUrl, TEMPLATE_VERSION } from "./cache-key";
export type {
  OgCardKind,
  OgCardProps,
  LessonCardProps,
  UnitCardProps,
  HomeCardProps,
} from "./types";
