import type { SourceMap } from "@week0/vfs";

export type InitEvent = {
  t: 0;
  type: "init";
  files: SourceMap;
  activeFile: string;
};
