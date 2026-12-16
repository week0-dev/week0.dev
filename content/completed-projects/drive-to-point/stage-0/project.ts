import { defineCompletedProject } from "@week0/metadata/define";

export default defineCompletedProject({
  id: "robot-speed-calculator",
  title: "Robot speed calculator",
  blurb: "Convert motor RPM, gear ratio, and wheel diameter into wheel speed.",
  language: "java",
  activeFile: "Main.java",
  files: ["Main.java", "readme.md"],
});
