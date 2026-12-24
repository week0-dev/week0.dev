import { fnv1a64 } from "@week0/utils";

import type { OgCardProps } from "./types";

export const TEMPLATE_VERSION = "19";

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
