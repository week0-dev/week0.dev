import type * as monacoEditor from "monaco-editor";

const START = /^\s*\/\/\s*week0:startHide\b/;
const END = /^\s*\/\/\s*week0:endHide\b/;
const HIDE_ABOVE = /^\s*\/\/\s*week0:hideAbove\b/;
const HIDE_BELOW = /^\s*\/\/\s*week0:hideBelow\b/;

type EditorWithHidden = monacoEditor.editor.IStandaloneCodeEditor & {
  setHiddenAreas: (ranges: monacoEditor.IRange[], source?: string) => void;
};

export function computeHiddenRanges(
  model: monacoEditor.editor.ITextModel,
): monacoEditor.IRange[] {
  const lineCount = model.getLineCount();
  const hidden = new Array<boolean>(lineCount + 1).fill(false);

  let openAt: number | null = null;
  for (let line = 1; line <= lineCount; line++) {
    const text = model.getLineContent(line);
    if (HIDE_ABOVE.test(text)) {
      for (let l = 1; l <= line; l++) hidden[l] = true;
    }
    if (HIDE_BELOW.test(text)) {
      for (let l = line; l <= lineCount; l++) hidden[l] = true;
      break;
    }
    if (openAt === null && START.test(text)) {
      openAt = line;
    } else if (openAt !== null && END.test(text)) {
      for (let l = openAt; l <= line; l++) hidden[l] = true;
      openAt = null;
    }
  }

  const ranges: monacoEditor.IRange[] = [];
  let runStart: number | null = null;
  for (let line = 1; line <= lineCount; line++) {
    if (hidden[line] && runStart === null) {
      runStart = line;
    } else if (!hidden[line] && runStart !== null) {
      ranges.push({
        startLineNumber: runStart,
        startColumn: 1,
        endLineNumber: line - 1,
        endColumn: model.getLineMaxColumn(line - 1),
      });
      runStart = null;
    }
  }
  if (runStart !== null) {
    ranges.push({
      startLineNumber: runStart,
      startColumn: 1,
      endLineNumber: lineCount,
      endColumn: model.getLineMaxColumn(lineCount),
    });
  }
  return ranges;
}

export function makeLineNumbersFn(
  ranges: monacoEditor.IRange[],
): (lineNumber: number) => string {
  const starts: number[] = [];
  const ends: number[] = [];
  const hiddenBefore: number[] = [];
  let running = 0;
  for (const r of ranges) {
    starts.push(r.startLineNumber);
    ends.push(r.endLineNumber);
    hiddenBefore.push(running);
    running += r.endLineNumber - r.startLineNumber + 1;
  }
  return (lineNumber: number) => {
    let hidden = 0;
    for (let i = 0; i < starts.length; i++) {
      if (lineNumber < starts[i]) break;
      if (lineNumber <= ends[i]) return "";
      hidden = hiddenBefore[i] + (ends[i] - starts[i] + 1);
    }
    return String(lineNumber - hidden);
  };
}

export function applyHiddenRegions(
  editor: monacoEditor.editor.IStandaloneCodeEditor,
  hide: boolean,
): void {
  const model = editor.getModel();
  if (!model) return;
  const ranges = hide ? computeHiddenRanges(model) : [];
  (editor as EditorWithHidden).setHiddenAreas(ranges, "week0-hide");
  editor.updateOptions({
    lineNumbers: ranges.length > 0 ? makeLineNumbersFn(ranges) : "on",
  });
}

export function rangeOverlapsHidden(
  range: monacoEditor.IRange,
  hidden: monacoEditor.IRange[],
): boolean {
  for (const h of hidden) {
    if (range.endLineNumber < h.startLineNumber) continue;
    if (range.startLineNumber > h.endLineNumber) continue;
    return true;
  }
  return false;
}

export function clampSelectionToVisible(
  selection: monacoEditor.ISelection,
  hidden: monacoEditor.IRange[],
  getLineMaxColumn: (line: number) => number,
): monacoEditor.ISelection | null {
  if (hidden.length === 0) return null;

  let anchorLine = selection.selectionStartLineNumber;
  let anchorCol = selection.selectionStartColumn;
  let cursorLine = selection.positionLineNumber;
  let cursorCol = selection.positionColumn;
  let changed = false;

  const containing = hidden.find(
    (h) => anchorLine >= h.startLineNumber && anchorLine <= h.endLineNumber,
  );
  if (containing) {
    if (containing.startLineNumber > 1) {
      anchorLine = containing.startLineNumber - 1;
      anchorCol = getLineMaxColumn(anchorLine);
    } else {
      anchorLine = containing.endLineNumber + 1;
      anchorCol = 1;
    }
    changed = true;
  }

  if (cursorLine > anchorLine) {
    for (const h of hidden) {
      if (h.startLineNumber <= anchorLine) continue;
      if (cursorLine >= h.startLineNumber) {
        cursorLine = h.startLineNumber - 1;
        cursorCol = getLineMaxColumn(cursorLine);
        changed = true;
      }
      break;
    }
  } else if (cursorLine < anchorLine) {
    for (let i = hidden.length - 1; i >= 0; i--) {
      const h = hidden[i];
      if (h.endLineNumber >= anchorLine) continue;
      if (cursorLine <= h.endLineNumber) {
        cursorLine = h.endLineNumber + 1;
        cursorCol = 1;
        changed = true;
      }
      break;
    }
  }

  if (!changed) return null;
  return {
    selectionStartLineNumber: anchorLine,
    selectionStartColumn: anchorCol,
    positionLineNumber: cursorLine,
    positionColumn: cursorCol,
  };
}
