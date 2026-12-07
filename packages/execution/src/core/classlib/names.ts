// Walk a TeaVM classlib blob (ungzipped). Format:
//
//   [u16 name_len][name bytes][u32 content_len][class bytes] × N
//
// All multi-byte integers are big-endian. Names include the `.class`
// suffix (e.g. "java/util/Scanner.class"); we strip it on return so
// callers get internal class names.
//
// Concatenating two valid blobs yields a valid blob — that's the
// composability primitive the Bundle API in phase 2 relies on. This
// walker works equally well on today's TeaVM `compile-classlib-teavm.bin`
// and on tomorrow's composed Corretto+bundle classlib.

const nameDecoder = new TextDecoder("utf-8");

export function extractClasslibNames(blob: Uint8Array): string[] {
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const names: string[] = [];
  let offset = 0;
  while (offset < blob.byteLength) {
    if (offset + 2 > blob.byteLength) break;
    const nameLen = view.getUint16(offset, false);
    offset += 2;
    if (offset + nameLen + 4 > blob.byteLength) break;
    const rawName = nameDecoder.decode(blob.subarray(offset, offset + nameLen));
    offset += nameLen;
    const contentLen = view.getUint32(offset, false);
    offset += 4;
    if (offset + contentLen > blob.byteLength) break;
    const name = rawName.endsWith(".class")
      ? rawName.slice(0, -".class".length)
      : rawName;
    names.push(name);
    offset += contentLen;
  }
  return names;
}

/** Walk the blob, yielding each entry's name + classfile bytes.
 *  Lower-level than `extractClasslibNames`; the entry walker in
 *  `entries.ts` consumes this to pull metadata from the `.class`
 *  payload. Keeping it separate lets `extractClasslibNames` stay
 *  O(bytes) with no allocation of class-byte subarrays when all we
 *  need is names. */
export type ClasslibTlvEntry = {
  internalName: string;
  classBytes: Uint8Array;
};

export function* walkClasslibTlv(
  blob: Uint8Array,
): Generator<ClasslibTlvEntry> {
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  let offset = 0;
  while (offset < blob.byteLength) {
    if (offset + 2 > blob.byteLength) break;
    const nameLen = view.getUint16(offset, false);
    offset += 2;
    if (offset + nameLen + 4 > blob.byteLength) break;
    const rawName = nameDecoder.decode(blob.subarray(offset, offset + nameLen));
    offset += nameLen;
    const contentLen = view.getUint32(offset, false);
    offset += 4;
    if (offset + contentLen > blob.byteLength) break;
    const internalName = rawName.endsWith(".class")
      ? rawName.slice(0, -".class".length)
      : rawName;
    yield {
      internalName,
      classBytes: blob.subarray(offset, offset + contentLen),
    };
    offset += contentLen;
  }
}
