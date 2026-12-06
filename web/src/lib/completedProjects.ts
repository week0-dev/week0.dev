import type { IndexedCompletedProject } from "~/lib/content";
import { getContentIndex } from "~/lib/content";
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
    files: { ...project.contents },
  };
}
