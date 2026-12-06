import type { IndexedStarter } from "~/lib/content";
import { getContentIndex } from "~/lib/content";
import { resolveCompletedProject } from "~/lib/completedProjects";
import { baseLocale } from "~/paraglide/runtime";

/** All starters, keyed by id. Locale-independent. */
export function getStarters(): Record<string, IndexedStarter> {
  return getContentIndex(baseLocale).starters;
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
 * when the id doesn't match a known starter.
 */
export function resolveStarter(id: string): ResolvedStarter | null {
  const starter = getStarter(id);
  if (!starter) return null;
  return {
    id: starter.id,
    title: starter.title,
    language: starter.language,
    activeFile: starter.activeFile,
    files: { ...starter.contents },
  };
}

// Playground-only: resolve either a starter or a completed project.
// The `s` URL param may hold either kind of id; the playground shell
// only cares about the resolved shape.
export function resolvePlaygroundSource(id: string): ResolvedStarter | null {
  const starter = resolveStarter(id);
  if (starter) return starter;
  const cp = resolveCompletedProject(id);
  if (!cp) return null;
  return {
    id: cp.id,
    title: cp.title,
    language: cp.language,
    activeFile: cp.activeFile,
    files: cp.files,
  };
}
