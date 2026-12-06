// Shared `NN-slug` segment parser. Authored as .mjs so both the codegen
// script (raw `node`) and the TS consumers can import it without an extra
// TS runner. Keep this file dependency-free.

export const LESSON_SEGMENT_RE = /^(\d+)-(.+)$/;

/**
 * Parse an `NN-slug` directory segment.
 * @param {string} name
 * @returns {{ order: number; slug: string }}
 */
export function parseSegment(name) {
  const m = name.match(LESSON_SEGMENT_RE);
  if (!m) throw new Error(`metadata: expected NN-slug, got "${name}"`);
  return { order: Number(m[1]), slug: m[2] };
}

/**
 * Soft parser: returns `null` instead of throwing. Used by filesystem
 * walkers that may encounter non-matching directories.
 * @param {string} name
 * @returns {{ order: number; slug: string } | null}
 */
export function tryParseSegment(name) {
  const m = name.match(LESSON_SEGMENT_RE);
  return m ? { order: Number(m[1]), slug: m[2] } : null;
}

/**
 * Drop the `NN-` prefix. Returns the input unchanged if no prefix matched.
 * @param {string} name
 * @returns {string}
 */
export function stripOrderPrefix(name) {
  return name.replace(/^\d+-/, "");
}
