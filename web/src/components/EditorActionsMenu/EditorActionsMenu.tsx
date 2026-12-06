import { AiOutlineReload } from "solid-icons/ai/AiOutlineReload";
import { AiOutlineExport } from "solid-icons/ai/AiOutlineExport";
import { useCodeRunner } from "@learnrobotics/editor/variants/code-runner";
import { ActionsMenu, useConfirm } from "@learnrobotics/ui";

export type EditorActionsMenuProps = {
  /** The starter to reset to on Reset to starter. */
  starter: {
    id: string;
    title: string;
    files: Record<string, string>;
    activeFile: string;
  };
};

/**
 * Three-dot dropdown rendered to the right of the editor panel header.
 * Owns the Reset-to-starter confirmation + Export (logs for now). Must
 * be mounted inside a CodeRunnerProvider.
 */
export function EditorActionsMenu(props: EditorActionsMenuProps) {
  const store = useCodeRunner();
  const confirm = useConfirm();

  const resetToStarter = () => {
    const currentFiles = store.files();
    const currentKeys = Object.keys(currentFiles);
    const starterKeys = Object.keys(props.starter.files);
    const nextKeys = new Set(starterKeys);
    const removed: string[] = [];
    const overwritten: string[] = [];
    const added: string[] = [];
    for (const path of currentKeys) {
      if (!nextKeys.has(path)) {
        store.deleteFile(path);
        removed.push(path);
      }
    }
    for (const [path, content] of Object.entries(props.starter.files)) {
      (currentKeys.includes(path) ? overwritten : added).push(path);
      store.setFileContent(path, content);
    }
    store.setActiveFile(props.starter.activeFile);
    console.log("[editor-actions] reset applied", {
      starterId: props.starter.id,
      activeFile: props.starter.activeFile,
      removed,
      overwritten,
      added,
    });
  };

  const onReset = () => {
    console.log("[editor-actions] reset requested", {
      starterId: props.starter.id,
      starterTitle: props.starter.title,
      currentFileCount: Object.keys(store.files()).length,
    });
    confirm({
      title: "Reset to starter?",
      description: (
        <>
          This discards every edit in this project and restores{" "}
          <span class="font-medium text-foreground">{props.starter.title}</span>{" "}
          to its starter files. The autosave will then push the reset state to
          the server.
        </>
      ),
      confirmLabel: "Reset",
      destructive: true,
      onConfirm: resetToStarter,
    });
  };

  const onExport = () => {
    const files = store.files();
    const fileKeys = Object.keys(files);
    const totalBytes = fileKeys.reduce(
      (sum, path) => sum + (files[path]?.length ?? 0),
      0,
    );
    console.log("[editor-actions] export", {
      starterId: props.starter.id,
      activeFile: store.activeFile(),
      fileKeys,
      fileCount: fileKeys.length,
      totalBytes,
    });
  };

  return (
    <ActionsMenu
      label="Editor actions"
      items={[
        {
          id: "reset",
          label: "Reset to starter",
          icon: <AiOutlineReload />,
          run: onReset,
        },
        {
          id: "export",
          label: "Export",
          icon: <AiOutlineExport />,
          run: onExport,
        },
      ]}
    />
  );
}
