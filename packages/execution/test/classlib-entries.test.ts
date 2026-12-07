// Classfile-metadata extractor. Builds minimal valid classfiles
// from scratch so tests don't depend on a real JDK on disk.

import { describe, expect, it } from "vitest";
import {
  extractClasslibEntries,
  parseClassfileMetadata,
} from "../src/core/classlib/entries";
import { walkClasslibTlv } from "../src/core/classlib/names";

type AccessFlags = {
  public?: boolean;
  final?: boolean;
  interface?: boolean;
  abstract?: boolean;
  annotation?: boolean;
  enum?: boolean;
};

function flagsToWord(f: AccessFlags): number {
  let w = 0;
  if (f.public) w |= 0x0001;
  if (f.final) w |= 0x0010;
  if (f.interface) w |= 0x0200;
  if (f.abstract) w |= 0x0400;
  if (f.annotation) w |= 0x2000;
  if (f.enum) w |= 0x4000;
  // ACC_SUPER (0x20) is implicit on every modern class; omit for
  // interfaces where it's reserved.
  if (!f.interface) w |= 0x0020;
  return w;
}

type ClassFileSpec = {
  thisName: string;
  superName?: string;
  interfaces?: readonly string[];
  flags?: AccessFlags;
  signatureAttr?: string;
  recordAttr?: boolean;
  permittedSubclassesAttr?: boolean;
};

function buildClassfile(spec: ClassFileSpec): Uint8Array {
  // Constant pool layout (indexed from 1):
  //   1: Utf8 thisName
  //   2: Class → 1
  //   3: Utf8 superName
  //   4: Class → 3
  //   5..: one (Utf8, Class) pair per interface
  //   next: Utf8 "Signature" (if sig)
  //   next: Utf8 signatureAttr string (if sig)
  //   next: Utf8 "Record" (if recordAttr)
  //   next: Utf8 "PermittedSubclasses" (if permittedSubclassesAttr)
  const super_ = spec.superName ?? "java/lang/Object";
  const interfaces = spec.interfaces ?? [];
  const enc = new TextEncoder();

  type Entry = { tag: 1; bytes: Uint8Array } | { tag: 7; nameIndex: number };
  const entries: Entry[] = [];
  const addUtf8 = (s: string): number => {
    entries.push({ tag: 1, bytes: enc.encode(s) });
    return entries.length; // 1-indexed
  };
  const addClass = (nameIndex: number): number => {
    entries.push({ tag: 7, nameIndex });
    return entries.length;
  };

  const thisNameIx = addUtf8(spec.thisName);
  const thisClassIx = addClass(thisNameIx);
  const superNameIx = addUtf8(super_);
  const superClassIx = addClass(superNameIx);
  const interfaceClassIxs = interfaces.map((i) => {
    const nameIx = addUtf8(i);
    return addClass(nameIx);
  });

  let signatureAttrNameIx = 0;
  let signatureUtf8Ix = 0;
  if (spec.signatureAttr !== undefined) {
    signatureAttrNameIx = addUtf8("Signature");
    signatureUtf8Ix = addUtf8(spec.signatureAttr);
  }
  let recordAttrNameIx = 0;
  if (spec.recordAttr) recordAttrNameIx = addUtf8("Record");
  let permittedAttrNameIx = 0;
  if (spec.permittedSubclassesAttr)
    permittedAttrNameIx = addUtf8("PermittedSubclasses");

  // Serialize.
  const chunks: Uint8Array[] = [];
  const push = (u: Uint8Array) => chunks.push(u);
  const u2 = (n: number) => {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, n, false);
    return b;
  };
  const u4 = (n: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n, false);
    return b;
  };

  // Magic + versions
  push(new Uint8Array([0xca, 0xfe, 0xba, 0xbe]));
  push(u2(0)); // minor
  push(u2(65)); // major (Java 21)

  // Constant pool
  push(u2(entries.length + 1)); // count = max_index + 1
  for (const e of entries) {
    if (e.tag === 1) {
      push(new Uint8Array([1]));
      push(u2(e.bytes.length));
      push(e.bytes);
    } else {
      push(new Uint8Array([7]));
      push(u2(e.nameIndex));
    }
  }

  push(u2(flagsToWord(spec.flags ?? {})));
  push(u2(thisClassIx));
  push(u2(superClassIx));
  push(u2(interfaceClassIxs.length));
  for (const ix of interfaceClassIxs) push(u2(ix));
  push(u2(0)); // fields_count
  push(u2(0)); // methods_count

  const classAttrs: Uint8Array[] = [];
  if (signatureAttrNameIx) {
    classAttrs.push(u2(signatureAttrNameIx));
    classAttrs.push(u4(2));
    classAttrs.push(u2(signatureUtf8Ix));
  }
  if (recordAttrNameIx) {
    classAttrs.push(u2(recordAttrNameIx));
    classAttrs.push(u4(2));
    classAttrs.push(u2(0)); // components_count = 0
  }
  if (permittedAttrNameIx) {
    classAttrs.push(u2(permittedAttrNameIx));
    classAttrs.push(u4(2));
    classAttrs.push(u2(0)); // number_of_classes = 0
  }
  const nAttrs =
    (signatureAttrNameIx ? 1 : 0) +
    (recordAttrNameIx ? 1 : 0) +
    (permittedAttrNameIx ? 1 : 0);
  push(u2(nAttrs));
  for (const b of classAttrs) push(b);

  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.byteLength;
  }
  return out;
}

function buildTlvBlob(
  classfiles: readonly { name: string; bytes: Uint8Array }[],
): Uint8Array {
  const chunks: Uint8Array[] = [];
  const enc = new TextEncoder();
  for (const { name, bytes } of classfiles) {
    const nameBytes = enc.encode(name);
    const header = new Uint8Array(2 + nameBytes.length + 4);
    const view = new DataView(header.buffer);
    view.setUint16(0, nameBytes.length, false);
    header.set(nameBytes, 2);
    view.setUint32(2 + nameBytes.length, bytes.byteLength, false);
    chunks.push(header);
    chunks.push(bytes);
  }
  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.byteLength;
  }
  return out;
}

describe("parseClassfileMetadata", () => {
  it("parses a plain public class", () => {
    const bytes = buildClassfile({
      thisName: "com/example/Foo",
      flags: { public: true },
    });
    const m = parseClassfileMetadata(bytes);
    expect(m).not.toBeNull();
    if (!m) return;
    expect(m.internalName).toBe("com/example/Foo");
    expect(m.kind).toBe("class");
    expect(m.modifiers).toEqual(["public"]);
    // java/lang/Object super → undefined (we drop the implicit base).
    expect(m.superInternal).toBeUndefined();
    expect(m.interfacesInternal).toEqual([]);
    expect(m.signatureRaw).toBeUndefined();
  });

  it("decodes interface + annotation + enum kinds", () => {
    const iface = parseClassfileMetadata(
      buildClassfile({
        thisName: "x/I",
        flags: { public: true, interface: true, abstract: true },
      }),
    );
    expect(iface?.kind).toBe("interface");
    // Interfaces are implicitly abstract — don't duplicate the keyword.
    expect(iface?.modifiers).toEqual(["public"]);

    const anno = parseClassfileMetadata(
      buildClassfile({
        thisName: "x/A",
        flags: {
          public: true,
          interface: true,
          abstract: true,
          annotation: true,
        },
      }),
    );
    expect(anno?.kind).toBe("annotation");

    const en = parseClassfileMetadata(
      buildClassfile({
        thisName: "x/E",
        flags: { public: true, final: true, enum: true },
      }),
    );
    expect(en?.kind).toBe("enum");
  });

  it("detects records via the Record attribute", () => {
    const rec = parseClassfileMetadata(
      buildClassfile({
        thisName: "x/R",
        flags: { public: true, final: true },
        recordAttr: true,
      }),
    );
    expect(rec?.kind).toBe("record");
  });

  it("flags sealed when PermittedSubclasses is present", () => {
    const sealed = parseClassfileMetadata(
      buildClassfile({
        thisName: "x/S",
        flags: { public: true, abstract: true },
        permittedSubclassesAttr: true,
      }),
    );
    expect(sealed?.modifiers).toContain("sealed");
  });

  it("surfaces supertype + interfaces", () => {
    const m = parseClassfileMetadata(
      buildClassfile({
        thisName: "x/Y",
        superName: "x/Base",
        interfaces: ["x/I1", "x/I2"],
        flags: { public: true },
      }),
    );
    expect(m?.superInternal).toBe("x/Base");
    expect(m?.interfacesInternal).toEqual(["x/I1", "x/I2"]);
  });

  it("captures the raw Signature attribute", () => {
    const sig = "<E:Ljava/lang/Object;>Ljava/lang/Object;";
    const m = parseClassfileMetadata(
      buildClassfile({
        thisName: "x/Generic",
        flags: { public: true },
        signatureAttr: sig,
      }),
    );
    expect(m?.signatureRaw).toBe(sig);
  });

  it("returns null on garbage bytes instead of throwing", () => {
    expect(parseClassfileMetadata(new Uint8Array(0))).toBeNull();
    expect(parseClassfileMetadata(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(
      parseClassfileMetadata(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])),
    ).toBeNull();
  });
});

describe("extractClasslibEntries", () => {
  it("walks a multi-entry TLV blob and parses each classfile", () => {
    const blob = buildTlvBlob([
      {
        name: "x/A.class",
        bytes: buildClassfile({ thisName: "x/A", flags: { public: true } }),
      },
      {
        name: "x/B.class",
        bytes: buildClassfile({
          thisName: "x/B",
          flags: { public: true, final: true },
          signatureAttr: "<T:Ljava/lang/Object;>Ljava/lang/Object;",
        }),
      },
    ]);
    // Sanity — blob is well-formed from walker's POV.
    expect([...walkClasslibTlv(blob)].map((e) => e.internalName)).toEqual([
      "x/A",
      "x/B",
    ]);
    const entries = extractClasslibEntries(blob);
    expect(entries).toHaveLength(2);
    expect(entries[0].internalName).toBe("x/A");
    expect(entries[1].modifiers).toContain("final");
    expect(entries[1].signatureRaw).toContain("<T:");
  });
});
