// TLV walker + classlib name extraction. Works on a hand-built blob
// so we don't need the real TeaVM classlib on disk.

import { describe, expect, it } from "vitest";
import {
  extractClasslibNames,
  walkClasslibTlv,
} from "../src/core/classlib/names";

function buildEntry(name: string, contentLen: number): Uint8Array {
  const nameBytes = new TextEncoder().encode(name);
  const buf = new Uint8Array(2 + nameBytes.length + 4 + contentLen);
  const view = new DataView(buf.buffer);
  view.setUint16(0, nameBytes.length, false);
  buf.set(nameBytes, 2);
  view.setUint32(2 + nameBytes.length, contentLen, false);
  // leave the content zeroed — walker doesn't inspect it
  return buf;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.byteLength, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.byteLength;
  }
  return out;
}

describe("extractClasslibNames", () => {
  it("walks three entries and strips the .class suffix", () => {
    const blob = concat(
      buildEntry("java/util/Scanner.class", 42),
      buildEntry("java/lang/Object.class", 100),
      buildEntry("com/example/Foo.class", 0),
    );
    expect(extractClasslibNames(blob)).toEqual([
      "java/util/Scanner",
      "java/lang/Object",
      "com/example/Foo",
    ]);
  });

  it("returns an empty array for a zero-length blob", () => {
    expect(extractClasslibNames(new Uint8Array(0))).toEqual([]);
  });

  it("concatenated blobs decode as a flat list — the Bundle primitive", () => {
    const a = concat(buildEntry("a/A.class", 10), buildEntry("a/B.class", 5));
    const b = concat(buildEntry("b/C.class", 0));
    const combined = concat(a, b);
    expect(extractClasslibNames(combined)).toEqual(["a/A", "a/B", "b/C"]);
  });

  it("skips a truncated trailer rather than throwing", () => {
    // Entry with content_len=100 but only 10 content bytes written.
    const nameBytes = new TextEncoder().encode("x/Y.class");
    const partial = new Uint8Array(2 + nameBytes.length + 4 + 10);
    const view = new DataView(partial.buffer);
    view.setUint16(0, nameBytes.length, false);
    partial.set(nameBytes, 2);
    view.setUint32(2 + nameBytes.length, 100, false);
    expect(extractClasslibNames(partial)).toEqual([]);
  });

  it("preserves class bytes in walkClasslibTlv", () => {
    const content = new Uint8Array([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 65]);
    const nameBytes = new TextEncoder().encode("x/Y.class");
    const entry = new Uint8Array(2 + nameBytes.length + 4 + content.byteLength);
    const view = new DataView(entry.buffer);
    view.setUint16(0, nameBytes.length, false);
    entry.set(nameBytes, 2);
    view.setUint32(2 + nameBytes.length, content.byteLength, false);
    entry.set(content, 2 + nameBytes.length + 4);
    const walked = [...walkClasslibTlv(entry)];
    expect(walked).toHaveLength(1);
    expect(walked[0].internalName).toBe("x/Y");
    expect([...walked[0].classBytes]).toEqual([...content]);
  });
});
