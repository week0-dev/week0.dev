import { content, type IndexedCompletedProject } from "@week0/content";
import { BASE_LOCALE as baseLocale } from "@week0/i18n";

export function getCompletedProjects(): Record<
  string,
  IndexedCompletedProject
> {
  return content.index.get(baseLocale).completedProjects;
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
 * Resolve a completed-project id to a file map + metadata. Async since
 * Wave 6: `content.loadCompletedProject(id)` lazily hydrates the file
 * contents through Vite chunks.
 */
export async function resolveCompletedProject(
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
