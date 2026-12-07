import { defineCompletedProject } from "../../../lib/define";

export default defineCompletedProject({
  id: "draw-a-field-text",
  title: "Robot speed table",
  blurb: "Print a table of wheel speeds across several configurations.",
  language: "java",
  activeFile: "Main.java",
  files: ["Main.java", "readme.md"],
});
