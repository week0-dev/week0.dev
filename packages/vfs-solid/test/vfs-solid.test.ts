import { describe, expect, it } from "vitest";
import { createRoot } from "solid-js";
import { createInMemoryVFS } from "@week0/vfs";
import { createVFSStore } from "../src";

describe("createVFSStore", () => {
  it("builds an in-memory VFS from {files, activeFile}", () => {
    createRoot((dispose) => {
      const store = createVFSStore({
        files: { "a.txt": "hi", "b.txt": "yo" },
        activeFile: "a.txt",
      });
      expect(store.files()).toEqual({ "a.txt": "hi", "b.txt": "yo" });
      expect(store.activeFile()).toBe("a.txt");
      expect(store.source()).toBe("hi");
      dispose();
    });
  });

  it("uses a pre-built VFS when {vfs, activeFile} is passed", () => {
    createRoot((dispose) => {
      const vfs = createInMemoryVFS({ "main.java": "class X {}" });
      const store = createVFSStore({ vfs, activeFile: "main.java" });
      expect(store.vfs).toBe(vfs);
      expect(store.source()).toBe("class X {}");
      dispose();
    });
  });

  it("files accessor reflects VFS writes", () => {
    createRoot((dispose) => {
      const store = createVFSStore({
        files: { "a.txt": "hi" },
        activeFile: "a.txt",
      });
      store.setSource("updated");
      expect(store.files()["a.txt"]).toBe("updated");
      store.setFileContent("b.txt", "new");
      expect(store.files()["b.txt"]).toBe("new");
      dispose();
    });
  });

  it("renameFile updates activeFile when renaming the active path", () => {
    createRoot((dispose) => {
      const store = createVFSStore({
        files: { "a.txt": "hi" },
        activeFile: "a.txt",
      });
      store.renameFile("a.txt", "c.txt");
      expect(store.activeFile()).toBe("c.txt");
      expect(store.source()).toBe("hi");
      dispose();
    });
  });

  it("renameFile is a no-op when destination exists", () => {
    createRoot((dispose) => {
      const store = createVFSStore({
        files: { "a.txt": "1", "b.txt": "2" },
        activeFile: "a.txt",
      });
      store.renameFile("a.txt", "b.txt");
      expect(store.activeFile()).toBe("a.txt");
      expect(store.files()).toEqual({ "a.txt": "1", "b.txt": "2" });
      dispose();
    });
  });

  it("deleteFile removes a path from the VFS", () => {
    createRoot((dispose) => {
      const store = createVFSStore({
        files: { "a.txt": "1", "b.txt": "2" },
        activeFile: "a.txt",
      });
      store.deleteFile("b.txt");
      expect(store.files()).toEqual({ "a.txt": "1" });
      dispose();
    });
  });
});
