import type * as monacoEditor from "monaco-editor";

const START = /^\s*\/\/\s*week0:startHide\b/;
const END = /^\s*\/\/\s*week0:endHide\b/;

type EditorWithHidden = monacoEditor.editor.IStandaloneCodeEditor & {
  setHiddenAreas: (ranges: monacoEditor.IRange[], source?: string) => void;
};

export function computeHiddenRanges(
  model: monacoEditor.editor.ITextModel,
): monacoEditor.IRange[] {
  const ranges: monacoEditor.IRange[] = [];
  const lineCount = model.getLineCount();
  let openAt: number | null = null;
  for (let line = 1; line <= lineCount; line++) {
    const text = model.getLineContent(line);
    if (openAt === null && START.test(text)) {
      openAt = line;
    } else if (openAt !== null && END.test(text)) {
      ranges.push({
        startLineNumber: openAt,
        startColumn: 1,
        endLineNumber: line,
        endColumn: model.getLineMaxColumn(line),
      });
      openAt = null;
    }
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
