/**
 * clamps number between lo and hi
 */
export function clamp(n: number, lo: number, hi: number): number {
  if (Number.isNaN(n)) return lo;

  return Math.max(lo, Math.min(hi, n));
}
