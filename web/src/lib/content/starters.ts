import { content, type IndexedStarter } from "@week0/content";
import { resolveCompletedProject } from "~/lib/content/completed-projects";
import { BASE_LOCALE as baseLocale } from "@week0/i18n";

/** All starters, keyed by id. Locale-independent. */
export function getStarters(): Record<string, IndexedStarter> {
  return content.index.get(baseLocale).starters;
}

export function getStarter(id: string): IndexedStarter | undefined {
  return getStarters()[id];
}

export type ResolvedStarter = {
  id: string;
  title: string;
  language: string;
  activeFile: string;
  files: Record<string, string>;
};

/**
 * Resolve a starter id to the shape the CodeRunner store wants
 * ({ files: Record<path, content>, activeFile, language }). Returns null
 * when the id doesn't match a known starter. Async since Wave 6:
 * `content.loadStarter(id)` lazily imports the starter's file bodies
 * through Vite chunks.
 */
export async function resolveStarter(
  id: string,
): Promise<ResolvedStarter | null> {
  const starter = getStarter(id);
  if (!starter) return null;
  const loaded = await content.loadStarter(id);
  return {
    id: starter.id,
    title: starter.title,
    language: starter.language,
    activeFile: starter.activeFile,
    files: { ...loaded.contents },
  };
}

// Playground-only: resolve either a starter or a completed project.
// The `s` URL param may hold either kind of id; the playground shell
// only cares about the resolved shape.
export async function resolvePlaygroundSource(
  id: string,
): Promise<ResolvedStarter | null> {
  const starter = await resolveStarter(id);
  if (starter) return starter;
  const cp = await resolveCompletedProject(id);
  if (!cp) return null;
  return {
    id: cp.id,
    title: cp.title,
    language: cp.language,
    activeFile: cp.activeFile,
    files: cp.files,
  };
}
