import {
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
  type JSX,
} from "solid-js";
import { Portal } from "solid-js/web";
import { useNavigate } from "@tanstack/solid-router";
import { CheckIcon } from "@week0/icons/CheckIcon";
import { DownIcon } from "@week0/icons/DownIcon";
import { LayoutIcon } from "@week0/icons/LayoutIcon";
import { UndoIcon } from "@week0/icons/UndoIcon";
import { UploadIcon } from "@week0/icons/UploadIcon";
import { ExportIcon } from "@week0/icons/ExportIcon";
import { DownloadIcon } from "@week0/icons/DownloadIcon";
import { zipSync, unzipSync } from "fflate";
import { useCodeRunner } from "@week0/editor/variants/code-runner";
import { useOptionalLayoutControl } from "@week0/editor/variants/shared";
import {
  useSessionMutable,
  useShowAdvanced,
  useShowHiddenCodeSections,
} from "@week0/db";
import { useConfirm } from "@week0/ui";
import { downloadBlob } from "@week0/utils";
import { createUserProject } from "~/server/handlers/user/projects";
import {
  setShowAdvanced,
  setShowHiddenCodeSections,
} from "~/server/handlers/user/session";

export type ProjectArchiveMenuProps = {
  /** Title rendered next to the dropdown chevron. */
  title: string;
  /** Lessons get the full three items; playground omits "archive and start
   *  from scratch" since it has no fixed starter to return to. */
  mode: "lesson" | "playground";
  /** Current starter definition. Required for "archive & restart" to know
   *  what state to restore. In playground mode this is unused. */
  starter?: {
    id: string;
    files: Record<string, string>;
    activeFile: string;
  };
};

type ActionItem = {
  kind: "action";
  id: string;
  label: string;
  icon?: JSX.Element;
  run: () => void | Promise<void>;
};

type ToggleItem = {
  kind: "toggle";
  id: string;
  label: string;
  checked: boolean;
  onToggle: (next: boolean) => void;
};

type MenuItem = ActionItem | ToggleItem | { kind: "separator"; id: string };

/**
 * Top-left project-archive dropdown. Replaces the bare title span (lessons)
 * / "← Playground" back link (playground) with a project-title trigger that
 * opens a menu of archive-shaped actions: upload a zip to replace the VFS,
 * open the current files as a new playground project, and (lessons only)
 * download a zip of the current VFS *then* reset to the lesson's starter.
 *
 * Must be mounted inside a CodeRunnerProvider.
 */
export function ProjectArchiveMenu(props: ProjectArchiveMenuProps) {
  const store = useCodeRunner();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const setOptimisticSession = useSessionMutable();
  const showHiddenCode = useShowHiddenCodeSections();
  const showAdvanced = useShowAdvanced();
  const layoutControl = useOptionalLayoutControl();
  const [open, setOpen] = createSignal(false);
  const [anchor, setAnchor] = createSignal<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  let triggerRef!: HTMLButtonElement;
  let menuRef: HTMLDivElement | undefined;
  let fileInputRef!: HTMLInputElement;

  const close = () => setOpen(false);
  const openMenu = () => {
    const r = triggerRef.getBoundingClientRect();
    setAnchor({ top: r.bottom, left: r.left });
    setOpen(true);
  };

  // Close on outside-click + Escape, same pattern as ActionsMenu.
  const onDocPointer = (e: PointerEvent) => {
    if (!open()) return;
    const t = e.target as Node;
    if (triggerRef.contains(t)) return;
    if (menuRef && menuRef.contains(t)) return;
    close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && open()) close();
  };
  const onReflow = () => {
    if (!open()) return;
    const r = triggerRef.getBoundingClientRect();
    setAnchor({ top: r.bottom, left: r.left });
  };
  onMount(() => {
    document.addEventListener("pointerdown", onDocPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onReflow, true);
    window.addEventListener("resize", onReflow);
  });
  onCleanup(() => {
    document.removeEventListener("pointerdown", onDocPointer);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("scroll", onReflow, true);
    window.removeEventListener("resize", onReflow);
  });

  // --- Archive helpers -------------------------------------------------

  /** Zip the current VFS. Matches the layout ExportButton uses so round-
   *  tripping (download → upload) is stable: `<rootDir>/<path>`. */
  function zipCurrentVfs(rootDir: string): Uint8Array<ArrayBuffer> {
    const files = store.files();
    const encoder = new TextEncoder();
    const input: Record<string, Uint8Array> = {};
    for (const [path, content] of Object.entries(files)) {
      const normalized = path.replace(/^\/+/, "");
      input[`${rootDir}/${normalized}`] = encoder.encode(content);
    }
    const zipped = zipSync(input, { level: 6 });
    // fflate's output buffer is reused across calls; copy so Blob gets an
    // exact-size slice (and TS stops complaining about ArrayBufferLike).
    const bytes = new Uint8Array(zipped.byteLength);
    bytes.set(zipped);
    return bytes;
  }

  function triggerDownload(bytes: Uint8Array<ArrayBuffer>, filename: string) {
    downloadBlob(new Blob([bytes], { type: "application/zip" }), filename);
  }

  /** Replace the VFS with the contents of a zip archive. Strips a shared
   *  top-level directory if every entry has one (matches our own export
   *  layout `<id>/...`); otherwise leaves paths untouched. Returns the
   *  path of the new active file (first .java, else first text file,
   *  else the previous activeFile if still present). */
  async function applyArchive(file: File): Promise<void> {
    const buf = new Uint8Array(await file.arrayBuffer());
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(buf);
    } catch (err) {
      alert(`Could not read archive: ${(err as Error).message}`);
      return;
    }
    // Filter out directory entries (fflate emits zero-byte entries for dirs
    // when the zip contains explicit dir records).
    const fileEntries = Object.entries(entries).filter(
      ([path, bytes]) => !path.endsWith("/") && bytes.byteLength >= 0,
    );
    if (fileEntries.length === 0) {
      alert("Archive is empty.");
      return;
    }
    // Strip the common root dir if present.
    const first = fileEntries[0]?.[0] ?? "";
    const rootSlash = first.indexOf("/");
    const prefix = rootSlash > 0 ? first.slice(0, rootSlash + 1) : "";
    const allShareRoot =
      prefix !== "" && fileEntries.every(([p]) => p.startsWith(prefix));

    const decoder = new TextDecoder();
    const nextFiles: Record<string, string> = {};
    for (const [rawPath, bytes] of fileEntries) {
      const path = allShareRoot ? rawPath.slice(prefix.length) : rawPath;
      if (!path) continue;
      nextFiles[path] = decoder.decode(bytes);
    }
    const nextKeys = new Set(Object.keys(nextFiles));

    const prevKeys = Object.keys(store.files());
    for (const path of prevKeys) {
      if (!nextKeys.has(path)) store.deleteFile(path);
    }
    for (const [path, content] of Object.entries(nextFiles)) {
      store.setFileContent(path, content);
    }

    const prevActive = store.activeFile();
    const nextActive =
      prevActive && nextKeys.has(prevActive)
        ? prevActive
        : (Object.keys(nextFiles).find((p) => p.endsWith(".java")) ??
          Object.keys(nextFiles)[0]!);
    store.setActiveFile(nextActive);
  }

  // --- Item actions ----------------------------------------------------

  const onUpload = () => {
    fileInputRef.click();
  };

  const onFilePicked = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    confirm({
      title: "Replace project with archive?",
      description: (
        <>
          Every file in the current project will be overwritten by the contents
          of <span class="font-medium text-foreground">{file.name}</span>. This
          cannot be undone from inside the editor.
        </>
      ),
      confirmLabel: "Replace",
      destructive: true,
      onConfirm: async () => {
        await applyArchive(file);
      },
    });
    // Reset so picking the same file twice re-fires `change`.
    input.value = "";
  };

  const onOpenInPlayground = async () => {
    const files = { ...store.files() };
    const activeFile =
      store.activeFile() ?? Object.keys(files)[0] ?? "Main.java";
    const title =
      props.mode === "lesson"
        ? `${props.title} (playground copy)`
        : `${props.title} (fork)`;
    try {
      const row = await createUserProject({
        data: {
          title,
          starterId: null,
          bindingKey: null,
          activeFile,
          files,
        },
      });
      // Programmatic cross-route nav goes through window.location because the
      // app uses a per-locale router basepath; see CLAUDE.md i18n section.
      window.location.href = `/playground?project=${encodeURIComponent(row.id)}`;
    } catch (err) {
      alert(`Could not create playground project: ${(err as Error).message}`);
    }
  };

  const onArchiveAndRestart = () => {
    const starter = props.starter;
    if (!starter) return;
    confirm({
      title: "Archive and start from scratch?",
      description: (
        <>
          This downloads a zip of your current files, then restores{" "}
          <span class="font-medium text-foreground">{props.title}</span> to its
          starter state. The autosave will push the reset state to the server.
        </>
      ),
      confirmLabel: "Archive & reset",
      destructive: true,
      onConfirm: () => {
        triggerDownload(
          zipCurrentVfs(starter.id),
          `${starter.id}-${new Date().toISOString().slice(0, 10)}.zip`,
        );
        const currentKeys = Object.keys(store.files());
        const starterKeys = new Set(Object.keys(starter.files));
        for (const path of currentKeys) {
          if (!starterKeys.has(path)) store.deleteFile(path);
        }
        for (const [path, content] of Object.entries(starter.files)) {
          store.setFileContent(path, content);
        }
        store.setActiveFile(starter.activeFile);
      },
    });
  };

  // --- Item list -------------------------------------------------------

  const onToggleHiddenCode = (next: boolean) => {
    const prev = showHiddenCode();
    setOptimisticSession({ showHiddenCodeSections: next });
    setShowHiddenCodeSections({
      data: { showHiddenCodeSections: next },
    }).catch(() => setOptimisticSession({ showHiddenCodeSections: prev }));
  };

  const onToggleAdvanced = (next: boolean) => {
    const prev = showAdvanced();
    setOptimisticSession({ showAdvanced: next });
    setShowAdvanced({ data: { showAdvanced: next } }).catch(() =>
      setOptimisticSession({ showAdvanced: prev }),
    );
  };

  const items = (): MenuItem[] => {
    const list: MenuItem[] = [
      {
        kind: "toggle",
        id: "show-hidden-code",
        label: "Show hidden code sections",
        checked: showHiddenCode(),
        onToggle: onToggleHiddenCode,
      },
      {
        kind: "toggle",
        id: "show-advanced",
        label: "Show advanced",
        checked: showAdvanced(),
        onToggle: onToggleAdvanced,
      },
      { kind: "separator", id: "sep-toggles" },
      {
        kind: "action",
        id: "upload",
        label: "Upload archive…",
        icon: <UploadIcon />,
        run: onUpload,
      },
      {
        kind: "action",
        id: "open-in-playground",
        label:
          props.mode === "lesson"
            ? "Open in playground"
            : "Fork as new playground project",
        icon: <ExportIcon />,
        run: onOpenInPlayground,
      },
    ];
    if (props.mode === "lesson" && props.starter) {
      list.push({
        kind: "action",
        id: "archive-and-restart",
        label: "Archive & start from scratch",
        icon: <DownloadIcon />,
        run: onArchiveAndRestart,
      });
    }
    if (layoutControl) {
      list.push({ kind: "separator", id: "sep-layout" });
      list.push({
        kind: "action",
        id: "open-layout-panel",
        label: "Open layout panel",
        icon: <LayoutIcon />,
        run: layoutControl.openLayoutPanel,
      });
      list.push({
        kind: "action",
        id: "reset-layout",
        label: "Reset layout",
        icon: <UndoIcon />,
        run: layoutControl.resetLayout,
      });
    }
    return list;
  };

  return (
    <div class="relative inline-flex min-w-0 items-center">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open()}
        onClick={() => (open() ? close() : openMenu())}
        class="inline-flex min-w-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-sm font-semibold tracking-tight hover:bg-background-offset"
      >
        <span class="truncate">{props.title}</span>
        <DownIcon class="h-2.5 w-2.5 flex-shrink-0 text-foreground-muted" />
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip,application/zip"
        class="hidden"
        onChange={onFilePicked}
      />
      <Show when={open()}>
        <Portal>
          <div
            ref={(el) => (menuRef = el)}
            role="menu"
            style={{
              position: "fixed",
              top: `${anchor().top + 4}px`,
              left: `${anchor().left}px`,
              "z-index": 50,
            }}
            class="min-w-[260px] rounded-md border border-background-offset bg-background py-1.5 text-sm shadow-lg"
          >
            <For each={items()}>
              {(item) => {
                if (item.kind === "separator") {
                  return <div class="my-1 border-t border-background-offset" />;
                }
                if (item.kind === "toggle") {
                  return (
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={item.checked}
                      onClick={() => item.onToggle(!item.checked)}
                      class="flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-background-offset"
                    >
                      <span
                        class="inline-flex h-4 w-4 items-center justify-center"
                        classList={{
                          "text-accent-primary": item.checked,
                          "text-foreground-subtle/40": !item.checked,
                        }}
                      >
                        <Show when={item.checked}>
                          <CheckIcon />
                        </Show>
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                }
                return (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      void item.run();
                    }}
                    class="flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-background-offset"
                  >
                    <Show when={item.icon}>
                      <span class="inline-flex h-4 w-4 items-center justify-center text-foreground-subtle">
                        {item.icon}
                      </span>
                    </Show>
                    <span>{item.label}</span>
                  </button>
                );
              }}
            </For>
          </div>
        </Portal>
      </Show>
    </div>
  );
}
