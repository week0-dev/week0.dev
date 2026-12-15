import {
  createSignal,
  createEffect,
  onCleanup,
  type JSX,
  onMount,
  mergeProps,
  on,
} from "solid-js";
import * as monacoEditor from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import JsonWorker from "monaco-editor/language/json/json.worker?worker";
import CssWorker from "monaco-editor/language/css/css.worker?worker";
import HtmlWorker from "monaco-editor/language/html/html.worker?worker";
import TsWorker from "monaco-editor/language/typescript/ts.worker?worker";
import loader, { type Monaco } from "@monaco-editor/loader";

(
  self as unknown as { MonacoEnvironment: monacoEditor.Environment }
).MonacoEnvironment = {
  getWorker(_workerId, label) {
    switch (label) {
      case "json":
        return new JsonWorker();
      case "css":
      case "scss":
      case "less":
        return new CssWorker();
      case "html":
      case "handlebars":
      case "razor":
        return new HtmlWorker();
      case "typescript":
      case "javascript":
        return new TsWorker();
      default:
        return new EditorWorker();
    }
  },
};

import { Loader } from "./Loader";
import { MonacoContainer } from "./MonacoContainer";
import { getOrCreateModel } from "./utils";
import type { LoaderParams } from "./types";
import type { SymbolStore } from "../symbols/store";
import { registerJavaCompletion } from "./javaCompletion";
import { registerJavaHover } from "./javaHover";
import {
  applyHiddenRegions,
  clampSelectionToVisible,
  computeHiddenRanges,
  rangeOverlapsHidden,
} from "./hiddenRegions";
import "./monaco.css";

const viewStates = new Map<
  string | undefined,
  monacoEditor.editor.ICodeEditorViewState | null
>();

export interface MonacoEditorProps {
  language?: string;
  value?: string;
  loadingState?: JSX.Element;
  class?: string;
  theme?: monacoEditor.editor.BuiltinTheme | string;
  path?: string;
  overrideServices?: monacoEditor.editor.IEditorOverrideServices;
  width?: string;
  height?: string;
  options?: monacoEditor.editor.IStandaloneEditorConstructionOptions;
  saveViewState?: boolean;
  loaderParams?: LoaderParams;
  onChange?: (
    value: string,
    event: monacoEditor.editor.IModelContentChangedEvent,
  ) => void;
  onMount?: (
    monaco: Monaco,
    editor: monacoEditor.editor.IStandaloneCodeEditor,
    model: monacoEditor.editor.ITextModel | null,
  ) => void;
  registerThemes?: (monaco: Monaco) => void;
  onBeforeUnmount?: (
    monaco: Monaco,
    editor: monacoEditor.editor.IStandaloneCodeEditor,
  ) => void;
  /** Optional per-session symbol store. When provided, registers a
   *  Java completion + hover provider on first mount. Providers
   *  read reactively from the store so autocomplete picks up new
   *  user-compiled classes without re-registration. */
  symbolStore?: SymbolStore;
  /** Reactive accessor for the lesson's anticipated imports (FQCNs).
   *  Read inside the completion provider on every request. Empty
   *  list = nothing anticipated; dropdown shows only
   *  `java.lang.*` + user classes + already-imported in the file. */
  anticipatedImports?: () => readonly string[];
  /** When this accessor returns true, lines marked by any of
   *  `// week0:startHide` / `// week0:endHide` pairs,
   *  `// week0:hideAbove` (hides everything up to and including the
   *  marker line), or `// week0:hideBelow` (hides the marker line and
   *  everything after it) are hidden from the view via
   *  `editor.setHiddenAreas` (model content unchanged, so the compiler
   *  still sees them). Re-evaluated on toggle and on every
   *  content/path change. Omit to disable hiding entirely. */
  hideWeek0Regions?: () => boolean;
  /** Human-readable label for Monaco's internal textarea (overrides
   *  Monaco's default `"Editor content;"`). Defaults to `Editing <path>`
   *  when `path` is set. Kept in sync as `path` changes. */
  ariaLabel?: string;
  /** Copy for the visually-hidden focus-entry button rendered before
   *  the editor. Keyboard users land on this button first; activating
   *  it calls `editor.focus()`. Tabbing past it without activation
   *  skips Monaco entirely, since Monaco is taken out of the tab order
   *  (`tabIndex: -1`). Defaults to `"Enter code editor"`. */
  enterEditorLabel?: string;
  /** Fired with Monaco's `tabFocusMode` option on every change (Ctrl+M
   *  or command-palette toggle) and once immediately post-mount so the
   *  caller's state reflects whatever value Monaco started with
   *  (Monaco keeps the toggle sticky across editor creates). */
  onTabFocusModeChange?: (enabled: boolean) => void;
}

export function MonacoEditor(inputProps: MonacoEditorProps) {
  const props = mergeProps(
    {
      theme: "vs",
      width: "100%",
      height: "100%",
      loadingState: "Loading…",
      saveViewState: true,
    },
    inputProps,
  );

  let containerRef!: HTMLDivElement;

  const [monaco, setMonaco] = createSignal<Monaco>();
  const [editor, setEditor] =
    createSignal<monacoEditor.editor.IStandaloneCodeEditor>();

  let abortInitialization: (() => void) | undefined;
  let monacoOnChangeSubscription: monacoEditor.IDisposable | undefined;
  let hiddenRegionsSubscription: monacoEditor.IDisposable | undefined;
  let hiddenSelectionSubscription: monacoEditor.IDisposable | undefined;
  let javaCompletionDisposable: monacoEditor.IDisposable | undefined;
  let javaHoverDisposable: monacoEditor.IDisposable | undefined;
  let isOnChangeSuppressed = false;
  let lastHiddenRanges: monacoEditor.IRange[] = [];
  let isHideGuardReverting = false;

  const resolveAriaLabel = () =>
    props.ariaLabel ?? (props.path ? `Editing ${props.path}` : "Code editor");

  onMount(async () => {
    console.log("[MonacoEditor] onMount: configuring loader");
    loader.config(inputProps.loaderParams ?? { monaco: monacoEditor });
    const loadMonaco = loader.init();

    abortInitialization = () => loadMonaco.cancel();

    try {
      console.log("[MonacoEditor] awaiting loader.init()");
      const m = await loadMonaco;
      console.log("[MonacoEditor] loader ready; registering themes");
      props.registerThemes?.(m);
      if (props.theme) m.editor.setTheme(props.theme);
      console.log("[MonacoEditor] creating editor", {
        path: props.path,
        language: props.language,
        valueLen: props.value?.length,
      });
      const ed = createEditor(m);
      setMonaco(m);
      setEditor(ed);
      console.log("[MonacoEditor] editor created; running props.onMount");
      ed.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyS, () => {
        console.log("[MonacoEditor] Ctrl+S intercepted");
      });
      if (props.symbolStore) {
        javaCompletionDisposable = registerJavaCompletion(
          m,
          props.symbolStore,
          { anticipatedImports: inputProps.anticipatedImports },
        );
        javaHoverDisposable = registerJavaHover(m, props.symbolStore);
      }

      props.onMount?.(m, ed, ed.getModel());

      // Mirror Monaco's `tabFocusMode` out to the caller.
      //
      // We don't own the toggle — Monaco's built-in
      // `editor.action.toggleTabFocusMode` command (bound to Ctrl+M) owns
      // it, and it stores state in a global singleton that `getOption`
      // can't always read back. We observe instead: `ed.onKeyDown` fires
      // on Ctrl+M (editor-focus scoped, so this only toggles when Monaco
      // would also toggle) and we flip our own mirror. Monaco's built-in
      // command still runs — we don't call `preventDefault`.
      let currentTabFocusMode = ed.getOption(
        m.editor.EditorOption.tabFocusMode,
      );
      props.onTabFocusModeChange?.(currentTabFocusMode);
      ed.onKeyDown((e: monacoEditor.IKeyboardEvent) => {
        if (
          (e.ctrlKey || e.metaKey) &&
          e.keyCode === m.KeyCode.KeyM &&
          !e.shiftKey &&
          !e.altKey
        ) {
          currentTabFocusMode = !currentTabFocusMode;
          props.onTabFocusModeChange?.(currentTabFocusMode);
        }
      });

      monacoOnChangeSubscription = ed.onDidChangeModelContent(
        (event: monacoEditor.editor.IModelContentChangedEvent) => {
          if (!isOnChangeSuppressed) {
            props.onChange?.(ed.getValue(), event);
          }
        },
      );

      // Hidden regions: re-scan on every content change so inserting a
      // new fence (or deleting one) updates the view immediately. Also
      // guard against edits whose pre-edit range overlaps a currently-
      // hidden region (Ctrl+A → Delete, Ctrl+Shift+K at a boundary,
      // paste across a hidden span, etc.) by reverting them.
      hiddenRegionsSubscription = ed.onDidChangeModelContent(
        (event: monacoEditor.editor.IModelContentChangedEvent) => {
          if (isHideGuardReverting) {
            isHideGuardReverting = false;
            return;
          }
          const hideActive = inputProps.hideWeek0Regions?.() ?? false;
          if (
            hideActive &&
            lastHiddenRanges.length > 0 &&
            event.changes.some((c) =>
              rangeOverlapsHidden(c.range, lastHiddenRanges),
            )
          ) {
            isHideGuardReverting = true;
            ed.trigger("week0-hide-guard", "undo", null);
            return;
          }
          applyHiddenRegions(ed, hideActive);
          const model = ed.getModel();
          lastHiddenRanges =
            hideActive && model ? computeHiddenRanges(model) : [];
        },
      );
      applyHiddenRegions(ed, inputProps.hideWeek0Regions?.() ?? false);
      {
        const model = ed.getModel();
        lastHiddenRanges =
          (inputProps.hideWeek0Regions?.() ?? false) && model
            ? computeHiddenRanges(model)
            : [];
      }

      // Selection clamp: when a selection endpoint lands inside (or
      // crosses) a hidden range, snap it back to the visible side of
      // the hit range. Covers Shift+Down / Shift+End-of-file / Ctrl+A.
      //
      // Only clamp when the user was explicitly navigating (reason =
      // Explicit, 3). Monaco emits cursor-state events with other
      // reasons during its own post-edit bookkeeping — notably
      // RecoverFromMarkers after a model change and NotSet from the
      // line-mapping-changed callback our own setHiddenAreas triggers
      // — and `lastHiddenRanges` is stale during that bookkeeping
      // (not updated until my onDidChangeModelContent handler runs),
      // so clamping on those events would rubber-band an Enter at the
      // visible-to-hidden boundary back onto the old visible line.
      hiddenSelectionSubscription = ed.onDidChangeCursorSelection(
        (e: monacoEditor.editor.ICursorSelectionChangedEvent) => {
          if (e.reason !== 3 /* CursorChangeReason.Explicit */) return;
          if (!(inputProps.hideWeek0Regions?.() ?? false)) return;
          if (lastHiddenRanges.length === 0) return;
          const model = ed.getModel();
          if (!model) return;
          const clamped = clampSelectionToVisible(
            e.selection,
            lastHiddenRanges,
            (line) => model.getLineMaxColumn(line),
          );
          if (clamped) ed.setSelection(clamped);
        },
      );

      console.log("[MonacoEditor] onMount complete");
    } catch (error: unknown) {
      if ((error as { type?: string } | null)?.type === "cancelation") {
        console.warn("[MonacoEditor] init cancelled");
        return;
      }
      console.error("[MonacoEditor] init failed", error);
    }
  });

  onCleanup(() => {
    const _editor = editor();
    if (!_editor) {
      abortInitialization?.();
      return;
    }

    props.onBeforeUnmount?.(monaco()!, _editor);
    monacoOnChangeSubscription?.dispose();
    hiddenRegionsSubscription?.dispose();
    hiddenSelectionSubscription?.dispose();
    javaCompletionDisposable?.dispose();
    javaHoverDisposable?.dispose();
    _editor.getModel()?.dispose();
    _editor.dispose();
  });

  createEffect(
    on(
      () => props.value,
      (value) => {
        const _editor = editor();
        if (!_editor || typeof value === "undefined") {
          return;
        }

        if (_editor.getOption(monaco()!.editor.EditorOption.readOnly)) {
          _editor.setValue(value);
          return;
        }

        if (value !== _editor.getValue()) {
          isOnChangeSuppressed = true;

          _editor.executeEdits("", [
            {
              range: _editor.getModel()!.getFullModelRange(),
              text: value,
              forceMoveMarkers: true,
            },
          ]);

          _editor.pushUndoStop();
          isOnChangeSuppressed = false;
        }
      },
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.options,
      (options) => {
        editor()?.updateOptions(options ?? {});
      },
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.theme,
      (theme) => {
        monaco()?.editor.setTheme(theme);
      },
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.language,
      (language) => {
        const model = editor()?.getModel();
        if (!language || !model) {
          return;
        }
        monaco()?.editor.setModelLanguage(model, language);
      },
      { defer: true },
    ),
  );

  createEffect(
    on(
      resolveAriaLabel,
      (ariaLabel) => {
        editor()?.updateOptions({ ariaLabel });
      },
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.path,
      (path, prevPath) => {
        const _monaco = monaco();
        if (!_monaco) {
          return;
        }

        const model = getOrCreateModel(
          _monaco,
          props.value ?? "",
          props.language,
          path,
        );

        const _editor = editor();
        if (_editor && model !== _editor.getModel()) {
          if (props.saveViewState) {
            viewStates.set(prevPath, _editor.saveViewState() ?? null);
          }
          _editor.setModel(model);
          if (props.saveViewState) {
            _editor.restoreViewState(viewStates.get(path) ?? null);
          }
          // Model swap resets Monaco's hidden-areas state on the editor,
          // so re-apply against the new model.
          const hide = inputProps.hideWeek0Regions?.() ?? false;
          applyHiddenRegions(_editor, hide);
          lastHiddenRanges = hide ? computeHiddenRanges(model) : [];
        }
      },
      { defer: true },
    ),
  );

  // React to the toggle: when `hideWeek0Regions` flips, re-apply.
  // Tracking a function-type prop via `on(() => props.hideWeek0Regions?.())`
  // ensures the effect re-runs on toggle as long as the caller passes a
  // reactive accessor (the normal pattern).
  createEffect(
    on(
      () => props.hideWeek0Regions?.() ?? false,
      (hide) => {
        const _editor = editor();
        if (!_editor) return;
        applyHiddenRegions(_editor, hide);
        const model = _editor.getModel();
        lastHiddenRanges = hide && model ? computeHiddenRanges(model) : [];
      },
      { defer: true },
    ),
  );

  const createEditor = (monaco: Monaco) => {
    const model = getOrCreateModel(
      monaco,
      props.value ?? "",
      props.language,
      props.path,
    );

    return monaco.editor.create(
      containerRef,
      {
        model,
        automaticLayout: true,
        fontFamily:
          '"Fira Code Variable", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        // Pulled out of the page's tab order: the visually-hidden
        // "Enter code editor" button in the wrapper is the sole
        // keyboard entry point, so Tab can flow past the editor
        // instead of getting captured by Monaco's textarea trap.
        tabIndex: -1,
        ariaLabel: resolveAriaLabel(),
        ...props.options,
      },
      props.overrideServices,
    );
  };

  return (
    <MonacoContainer
      class={props.class}
      width={props.width}
      height={props.height}
    >
      <button
        type="button"
        class="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:left-2 focus-visible:top-2 focus-visible:z-10 focus-visible:rounded focus-visible:border focus-visible:border-accent-primary focus-visible:bg-background-offset focus-visible:px-3 focus-visible:py-1 focus-visible:text-sm focus-visible:text-primary"
        onClick={() => editor()?.focus()}
      >
        {props.enterEditorLabel ?? "Enter code editor"}
      </button>
      {!editor() && <Loader>{props.loadingState}</Loader>}
      <div style={{ width: "100%", height: "100%" }} ref={containerRef} />
    </MonacoContainer>
  );
}
