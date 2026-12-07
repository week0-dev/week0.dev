// Helpers shared between the one-shot pipeline and the long-lived
// Session. Not re-exported from the package barrel.

// Replicates preview2-shim's internal consoleStream: assembles the
// wasm-emitted byte stream into whole lines and forwards each line to a
// writer. Not exported from the shim, so we duplicate it here — small,
// self-contained, and lets us pass a per-invocation writer into WASIShim
// instead of mutating cli.js's module-level handler.
export function lineBufferedStream(writeLine: (line: string) => void) {
  const decoder = new TextDecoder();
  let pending = "";
  const emit = () => {
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) {
      writeLine(line.endsWith("\r") ? line.slice(0, -1) : line);
    }
  };
  const flush = () => {
    pending += decoder.decode();
    if (pending) writeLine(pending);
    pending = "";
  };
  return {
    write(contents: Uint8Array) {
      pending += decoder.decode(contents, { stream: true });
      emit();
    },
    flush,
    blockingFlush() {
      flush();
    },
    drop: flush,
  };
}
