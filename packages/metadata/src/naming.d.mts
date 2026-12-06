export const LESSON_SEGMENT_RE: RegExp;

export function parseSegment(name: string): { order: number; slug: string };

export function tryParseSegment(
  name: string,
): { order: number; slug: string } | null;

export function stripOrderPrefix(name: string): string;
