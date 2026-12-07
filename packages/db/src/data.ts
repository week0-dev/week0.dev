export { requireAdmin } from "./data/guards";
export { requireUser } from "./data/session";
export { listUsers, readUserDetails, removeUser } from "./data/users";
export { readAdminStats } from "./data/stats";
export {
  summarizeSession,
  writeThemeKind,
  writeSystemPrompt,
  writeCodeSystemPrompt,
  writeTabSize,
  writeShowMarkdownCopy,
  writeHideTopbarInFullscreen,
  writeFavoriteTheme,
  markTermsAccepted,
  readTermsAcceptedAt,
} from "./data/session";
export {
  listCustomThemes,
  getCustomTheme,
  createCustomTheme,
  updateCustomTheme,
  deleteCustomTheme,
} from "./data/custom-themes";
export type {
  CustomThemeRecord,
  CustomThemeSummary,
  CreateCustomThemeInput,
  UpdateCustomThemeInput,
} from "./data/custom-themes";
export {
  listProjects,
  listProjectsWithFiles,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  getOrCreateBoundProject,
  migrateProjectsOwner,
  detachAllBoundProjects,
} from "./data/projects";
export type {
  ProjectSummary,
  ProjectRecord,
  CreateProjectInput,
  UpdateProjectPatch,
} from "./data/projects";
export {
  saveQuizResult,
  listQuizResults,
  listAllQuizResults,
  masteredQuestionIds,
  deleteAllQuizResults,
} from "./data/quizzes";
export type { StoredQuizResult, QuizResultRecord } from "./data/quizzes";
export { readOwnExport } from "./data/export";
export type {
  OwnExportBundle,
  OwnUserExport,
  OwnAccountExport,
  OwnConfigExport,
} from "./data/export";
export {
  recordLessonStarted,
  listLessonsStarted,
  hasStartedLesson,
  disableAllLessonsStarted,
  disableLessonStarted,
} from "./data/lesson-started";
export type { LessonStartedRecord } from "./data/lesson-started";
export {
  listCollapsedCourses,
  markCourseCollapsed,
  markCourseExpanded,
} from "./data/collapsed-course";
export {
  recordLessonFinished,
  listLessonsFinished,
  disableAllLessonsFinished,
  disableLessonFinished,
} from "./data/lesson-finished";
export type { LessonFinishedRecord } from "./data/lesson-finished";
export {
  savePlacementAttempt,
  listPlacementAttempts,
  recordPlacementPassed,
  listPlacementPassed,
  listPlacementPassedLessonIds,
} from "./data/placement";
export type {
  PlacementAnswer,
  StoredPlacementAttempt,
  PlacementAttemptRecord,
  PlacementPassedRecord,
  PlacementPassedInsert,
} from "./data/placement";
