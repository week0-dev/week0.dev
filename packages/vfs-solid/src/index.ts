// @week0/vfs-solid — thin Solid reactivity layer over @week0/vfs.
// Keeps the VFS package framework-agnostic; editors/providers that want
// signal-driven file access live here instead.

import { createSignal, onCleanup, type Accessor } from "solid-js";
import { createInMemoryVFS, type SourceMap, type VFS } from "@week0/vfs";

export type VFSStoreInit =
  { files: SourceMap; activeFile: string } | { vfs: VFS; activeFile: string };

export interface VFSStore {
  vfs: VFS;
  files: Accessor<SourceMap>;
  activeFile: Accessor<string>;
  setActiveFile: (path: string) => void;
  source: Accessor<string>;
  setSource: (next: string) => void;
  setFileContent: (path: string, content: string) => void;
  deleteFile: (path: string) => void;
  renameFile: (from: string, to: string) => void;
}

export function createVFSStore(init: VFSStoreInit): VFSStore {
  const vfs = "vfs" in init ? init.vfs : createInMemoryVFS(init.files);

  const [files, setFiles] = createSignal<SourceMap>(vfs.snapshot());
  const unsubscribe = vfs.subscribe(() => setFiles(vfs.snapshot()));
  onCleanup(unsubscribe);

  const [activeFile, setActiveFile] = createSignal(init.activeFile);

  const source: Accessor<string> = () => files()[activeFile()] ?? "";

  function setSource(next: string) {
    vfs.write(activeFile(), next);
  }
  function setFileContent(path: string, content: string) {
    vfs.write(path, content);
  }
  function deleteFile(path: string) {
    vfs.delete(path);
  }
  function renameFile(from: string, to: string) {
    if (from === to) return;
    if (!vfs.has(from) || vfs.has(to)) return;
    vfs.rename(from, to);
    if (activeFile() === from) setActiveFile(to);
  }

  return {
    vfs,
    files,
    activeFile,
    setActiveFile,
    source,
    setSource,
    setFileContent,
    deleteFile,
    renameFile,
  };
}
