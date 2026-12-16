import type { IndexedStarter } from "~/lib/content";
import { getContentIndex } from "~/lib/content";
import { resolveCompletedProject } from "~/lib/completedProjects";
import { content } from "@week0/content";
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
 *
 * TODO(wave-6): make this async by awaiting `content.loadStarter(id)` so
 * files hydrate off the lazy file loaders instead of a sync stub. The
 * sync surface stays for one more wave so the editor's seed path stays
 * synchronous through its current callers.
 */
export function resolveStarter(id: string): ResolvedStarter | null {
  const starter = getStarter(id);
  if (!starter) return null;
  return {
    id: starter.id,
    title: starter.title,
    language: starter.language,
    activeFile: starter.activeFile,
    // Wave 4: starter file contents are no longer materialized on the
    // index — the files load through `content.loadStarter(id)`. Wave 6
    // flips call sites to async; this stub keeps a sync surface with
    // empty files so the type-level and build paths line up.
    files: {},
  };
}

export async function resolveStarterAsync(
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
