// Shared `NN-slug` segment parser. Dependency-free.

const LESSON_SEGMENT_RE = /^(\d+)-(.+)$/;

/** Parse an `NN-slug` directory segment. Throws if the segment doesn't match. */
export function parseSegment(name: string): { order: number; slug: string } {
  const m = name.match(LESSON_SEGMENT_RE);
  if (!m) throw new Error(`metadata: expected NN-slug, got "${name}"`);
  return { order: Number(m[1]), slug: m[2]! };
}

/** Soft parser: returns `null` instead of throwing. Used by filesystem
 *  walkers that may encounter non-matching directories. */
export function tryParseSegment(
  name: string,
): { order: number; slug: string } | null {
  const m = name.match(LESSON_SEGMENT_RE);
  return m ? { order: Number(m[1]), slug: m[2]! } : null;
}

/** Drop the `NN-` prefix. Returns the input unchanged if no prefix matched. */
export function stripOrderPrefix(name: string): string {
  return name.replace(/^\d+-/, "");
}
