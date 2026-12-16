import type { IndexedCompletedProject } from "~/lib/content";
import { getContentIndex } from "~/lib/content";
import { content } from "@week0/content";
import { baseLocale } from "~/paraglide/runtime";

export function getCompletedProjects(): Record<
  string,
  IndexedCompletedProject
> {
  return getContentIndex(baseLocale).completedProjects;
}

export function getCompletedProject(
  id: string,
): IndexedCompletedProject | undefined {
  return getCompletedProjects()[id];
}

export type ResolvedCompletedProject = {
  id: string;
  title: string;
  blurb: string;
  language: string;
  activeFile: string;
  files: Record<string, string>;
};

/**
 * Wave 4: completed-project file contents are no longer materialized on
 * the index — they load via `content.loadCompletedProject(id)`. This sync
 * wrapper stubs an empty file map; Wave 6 migrates call sites to the
 * async form below.
 */
export function resolveCompletedProject(
  id: string,
): ResolvedCompletedProject | null {
  const project = getCompletedProject(id);
  if (!project) return null;
  return {
    id: project.id,
    title: project.title,
    blurb: project.blurb,
    language: project.language,
    activeFile: project.activeFile,
    files: {},
  };
}

export async function resolveCompletedProjectAsync(
  id: string,
): Promise<ResolvedCompletedProject | null> {
  const project = getCompletedProject(id);
  if (!project) return null;
  const loaded = await content.loadCompletedProject(id);
  return {
    id: project.id,
    title: project.title,
    blurb: project.blurb,
    language: project.language,
    activeFile: project.activeFile,
    files: { ...loaded.contents },
  };
}
