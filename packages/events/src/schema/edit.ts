import type { MonacoChange, MonacoRange } from "./monaco";

export type EditEvent = {
  t: number;
  type: "edit";
  file: string;
  changes: MonacoChange[];
};

export type CursorEvent = {
  t: number;
  type: "cursor";
  file: string;
  line: number;
  column: number;
};

export type SelectionEvent = {
  t: number;
  type: "selection";
  file: string;
  ranges: MonacoRange[];
};
