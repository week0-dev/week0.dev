export type AutoPauseEvent = {
  t: number;
  type: "auto-pause";
  resumeOn?: "edit" | "button";
};
