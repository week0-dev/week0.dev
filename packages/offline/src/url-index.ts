// Table: url_index - url → (lessonId, locale, category, mime).
//
// Thin wrapper around the url_index object store. Writes are mirrored
// from lesson-bodies.ts on every lesson row write (in the same
// transaction); reads happen from the SW's fetch handler to resolve a
// URL to the lesson row that owns its bytes.

import { withDb } from "./db";
import type { UrlIndexRow } from "./schema";

export async function lookup(url: string): Promise<UrlIndexRow | null> {
  if (typeof indexedDB === "undefined") return null;
  return withDb((txFor) => txFor("url_index", "readonly").get(url));
}

export async function put(row: UrlIndexRow): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await withDb((txFor) => txFor("url_index", "readwrite").put(row));
}

export async function remove(url: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await withDb((txFor) => txFor("url_index", "readwrite").delete(url));
}

export async function list(): Promise<UrlIndexRow[]> {
  if (typeof indexedDB === "undefined") return [];
  return withDb((txFor) => txFor("url_index", "readonly").list());
}
