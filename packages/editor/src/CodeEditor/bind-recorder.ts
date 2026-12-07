import type * as monacoEditor from "monaco-editor";
import {
  type EventDispatcher,
  type MonacoChange,
  type MonacoRange,
} from "@week0/events";

export type Disposer = () => void;

export interface BindRecorderOptions {
  fileOf: () => string;
  now?: () => number;
  throttleMs?: number;
}

type EditorLike = Pick<
  monacoEditor.editor.IStandaloneCodeEditor,
  "onDidChangeCursorPosition" | "onDidChangeCursorSelection" | "getModel"
>;

type ModelLike = Pick<monacoEditor.editor.ITextModel, "onDidChangeContent">;

function toRange(r: {
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
}): MonacoRange {
  return {
    startLineNumber: r.startLineNumber,
    startColumn: r.startColumn,
    endLineNumber: r.endLineNumber,
    endColumn: r.endColumn,
  };
}

export function bindRecorder(
  editor: EditorLike,
  eventDispatcher: EventDispatcher,
  opts: BindRecorderOptions,
  // Optional model override, useful when the caller already has the model
  // handle from `onMount`'s third arg. Falls back to `editor.getModel()`.
  modelOverride?: ModelLike | null,
): Disposer {
  const throttleMs = opts.throttleMs ?? 100;
  // Prefer an explicit `now` override, then the dispatcher's clock (which the
  // recorder sets to track the audio timeline once capture begins), then a
  // bind-time performance.now fallback. The fallback is only for tests /
  // non-recording use — the recorder always sets dispatcher.setClock before
  // resuming, so real events ride the audio clock.
  const t0 =
    typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : Date.now();
  const localNow = () => {
    const current =
      typeof performance !== "undefined" &&
      typeof performance.now === "function"
        ? performance.now()
        : Date.now();
    return Math.round(current - t0);
  };
  const now =
    opts.now ??
    (() => {
      const dispatcherT = eventDispatcher.now();
      return dispatcherT > 0 ? dispatcherT : localNow();
    });

  const model: ModelLike | null = modelOverride ?? editor.getModel();
  const disposers: Array<() => void> = [];

  if (model) {
    const changeSubscription = model.onDidChangeContent((event) => {
      if (eventDispatcher.isPaused()) return;
      const changes: MonacoChange[] = event.changes.map((c) => ({
        range: toRange(c.range),
        text: c.text,
      }));
      eventDispatcher.emit({
        t: now(),
        type: "edit",
        file: opts.fileOf(),
        changes,
      });
    });
    disposers.push(() => changeSubscription.dispose());
  }

  // Throttle cursor/selection: leading emit + trailing timer.
  const makeThrottled = <T>(emitFn: (payload: T) => void) => {
    let lastEmit = -Infinity;
    let pending: T | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const flush = () => {
      timer = null;
      if (pending !== null) {
        lastEmit = now();
        const payload = pending;
        pending = null;
        emitFn(payload);
      }
    };

    const schedule = (payload: T) => {
      if (eventDispatcher.isPaused()) return;
      const t = now();
      if (t - lastEmit >= throttleMs) {
        lastEmit = t;
        emitFn(payload);
      } else {
        pending = payload;
        if (!timer) {
          timer = setTimeout(flush, throttleMs - (t - lastEmit));
        }
      }
    };

    return {
      schedule,
      dispose: () => {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        pending = null;
      },
    };
  };

  const cursorThrottle = makeThrottled<{ line: number; column: number }>(
    ({ line, column }) => {
      eventDispatcher.emit({
        t: now(),
        type: "cursor",
        file: opts.fileOf(),
        line,
        column,
      });
    },
  );

  const selectionThrottle = makeThrottled<MonacoRange[]>((ranges) => {
    eventDispatcher.emit({
      t: now(),
      type: "selection",
      file: opts.fileOf(),
      ranges,
    });
  });

  const cursorSub = editor.onDidChangeCursorPosition((e) => {
    cursorThrottle.schedule({
      line: e.position.lineNumber,
      column: e.position.column,
    });
  });
  disposers.push(() => cursorSub.dispose());

  const selectionSub = editor.onDidChangeCursorSelection((e) => {
    const ranges = [e.selection, ...(e.secondarySelections ?? [])].map(toRange);
    selectionThrottle.schedule(ranges);
  });
  disposers.push(() => selectionSub.dispose());

  disposers.push(() => cursorThrottle.dispose());
  disposers.push(() => selectionThrottle.dispose());

  return () => {
    for (const d of disposers) d();
  };
}
