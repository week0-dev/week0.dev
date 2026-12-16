// Content-addressed cache keys for OG images.
//
// The hash input covers (a) every visible card field and (b) the
// template version. Bump TEMPLATE_VERSION whenever a template layout
// or color changes — all cached images invalidate on next access.
//
// Sync FNV-1a 64-bit is used (not SHA-256) so callers like route
// `head()` — which runs synchronously in TanStack — can compute the
// image URL inline without an async hop. 64 bits is plenty of entropy
// at this scale: with a few thousand cache keys, collision probability
// is < 1 in 10 billion.

import type { OgCardProps } from "./types";

/** Bump this when any template's rendered output changes. Invalidates
 * every cached image on the next request.
 *  "2" — dark bg + three-color week0.dev logo + italic FIRST® tagline
 *        + markdown-rendered description.
 *  "3" — grid-line background replaced with the practice-field
 *        tile-field.svg from @week0/assets. */
export const TEMPLATE_VERSION = "16";

/** `og/<kind>/<16-hex-char>.png`. */
export function ogCacheKey(props: OgCardProps): string {
  const normalized = canonicalize(props);
  const hashInput = JSON.stringify({ v: TEMPLATE_VERSION, ...normalized });
  return `og/${props.kind}/${fnv1a64(hashInput)}.png`;
}

function canonicalize<T extends Record<string, unknown>>(obj: T): T {
  const keys = Object.keys(obj).sort() as (keyof T)[];
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    out[k as string] = obj[k];
  }
  return out as T;
}

/** FNV-1a 64-bit as a 16-char lowercase hex string. Fast, deterministic,
 * non-cryptographic — we're using it as an identity key, not a
 * tamper-resistant digest. */
function fnv1a64(input: string): string {
  const FNV_PRIME = 0x100000001b3n;
  const FNV_OFFSET = 0xcbf29ce484222325n;
  const MASK = 0xffffffffffffffffn;
  let hash = FNV_OFFSET;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash ^ BigInt(input.charCodeAt(i))) & MASK;
    hash = (hash * FNV_PRIME) & MASK;
  }
  return hash.toString(16).padStart(16, "0");
}
