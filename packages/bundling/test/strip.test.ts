import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { stripClassfile, isModuleInfo } from "../src/classfile/strip";

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(here, "fixtures");

const scannerBytes = () =>
  new Uint8Array(readFileSync(join(FIXTURES, "Scanner.class")));
const arrayListBytes = () =>
  new Uint8Array(readFileSync(join(FIXTURES, "ArrayList.class")));

// Minimal classfile reader for test assertions. Mirrors the shape of
// `packages/execution/src/core/classlib/entries.ts` but reads methods +
// fields + their attribute names, which `entries.ts` deliberately skips.

type Member = {
  access: number;
  name: string;
  descriptor: string;
  attrNames: string[];
};

type Parsed = {
  utf8s: Map<number, string>;
  accessFlags: number;
  thisClass: string;
  fields: Member[];
  methods: Member[];
  classAttrNames: string[];
};

function parse(bytes: Uint8Array): Parsed {
  let p = 0;
  const u1 = () => bytes[p++];
  const u2 = () => {
    const v = (bytes[p] << 8) | bytes[p + 1];
    p += 2;
    return v;
  };
  const u4 = () => {
    const v =
      bytes[p] * 0x1000000 +
      ((bytes[p + 1] << 16) | (bytes[p + 2] << 8) | bytes[p + 3]);
    p += 4;
    return v;
  };
  if (u4() !== 0xcafebabe) throw new Error("bad magic");
  p += 4; // minor + major
  const cpCount = u2();
  const utf8s = new Map<number, string>();
  const classNameIdx = new Map<number, number>(); // cp class index → name_index
  let i = 1;
  while (i < cpCount) {
    const tag = u1();
    switch (tag) {
      case 1: {
        const length = u2();
        utf8s.set(
          i,
          new TextDecoder("utf-8").decode(bytes.subarray(p, p + length)),
        );
        p += length;
        break;
      }
      case 3:
      case 4:
      case 9:
      case 10:
      case 11:
      case 12:
      case 17:
      case 18:
        p += 4;
        break;
      case 5:
      case 6:
        p += 8;
        i++;
        break;
      case 7: {
        const nameIdx = u2();
        classNameIdx.set(i, nameIdx);
        break;
      }
      case 8:
      case 16:
      case 19:
      case 20:
        p += 2;
        break;
      case 15:
        p += 3;
        break;
      default:
        throw new Error(`unknown cp tag ${tag} @${i}`);
    }
    i++;
  }
  const accessFlags = u2();
  const thisClassIdx = u2();
  const thisClass = utf8s.get(classNameIdx.get(thisClassIdx)!)!;
  p += 2; // super
  const ifcsCount = u2();
  p += 2 * ifcsCount;

  const readAttrs = (): string[] => {
    const n = u2();
    const names: string[] = [];
    for (let j = 0; j < n; j++) {
      const nameIdx = u2();
      const length = u4();
      names.push(utf8s.get(nameIdx)!);
      p += length;
    }
    return names;
  };
  const readMembers = (): Member[] => {
    const n = u2();
    const out: Member[] = [];
    for (let j = 0; j < n; j++) {
      const access = u2();
      const nameIdx = u2();
      const descIdx = u2();
      const name = utf8s.get(nameIdx)!;
      const descriptor = utf8s.get(descIdx)!;
      const attrNames = readAttrs();
      out.push({ access, name, descriptor, attrNames });
    }
    return out;
  };

  const fields = readMembers();
  const methods = readMembers();
  const classAttrNames = readAttrs();
  if (p !== bytes.length) {
    throw new Error(`trailing bytes: ${bytes.length - p}`);
  }
  return { utf8s, accessFlags, thisClass, fields, methods, classAttrNames };
}

describe("stripClassfile", () => {
  it("round-trips Scanner.class — signatures preserved, Code dropped", () => {
    const original = scannerBytes();
    const stripped = stripClassfile(original);
    expect(stripped.length).toBeLessThan(original.length);

    const o = parse(original);
    const s = parse(stripped);

    expect(s.thisClass).toBe("java/util/Scanner");
    expect(s.accessFlags).toBe(o.accessFlags);

    // Same number of fields + methods.
    expect(s.fields.length).toBe(o.fields.length);
    expect(s.methods.length).toBe(o.methods.length);

    // Each method retains name + descriptor.
    for (let i = 0; i < o.methods.length; i++) {
      expect(s.methods[i].name).toBe(o.methods[i].name);
      expect(s.methods[i].descriptor).toBe(o.methods[i].descriptor);
      expect(s.methods[i].access).toBe(o.methods[i].access);
      // Code must be gone.
      expect(s.methods[i].attrNames).not.toContain("Code");
      // Signature preserved when original had it.
      if (o.methods[i].attrNames.includes("Signature")) {
        expect(s.methods[i].attrNames).toContain("Signature");
      }
      // Exceptions preserved when original had it.
      if (o.methods[i].attrNames.includes("Exceptions")) {
        expect(s.methods[i].attrNames).toContain("Exceptions");
      }
    }

    // Class-level: SourceFile + BootstrapMethods must be gone.
    expect(s.classAttrNames).not.toContain("SourceFile");
    expect(s.classAttrNames).not.toContain("SourceDebugExtension");
    expect(s.classAttrNames).not.toContain("BootstrapMethods");
  });

  it("round-trips ArrayList.class with Signature + InnerClasses preserved", () => {
    const original = arrayListBytes();
    const stripped = stripClassfile(original);
    const o = parse(original);
    const s = parse(stripped);
    expect(s.thisClass).toBe("java/util/ArrayList");

    if (o.classAttrNames.includes("Signature")) {
      expect(s.classAttrNames).toContain("Signature");
    }
    if (o.classAttrNames.includes("InnerClasses")) {
      expect(s.classAttrNames).toContain("InnerClasses");
    }
  });

  it("preserves ConstantValue on static final fields", () => {
    const original = arrayListBytes();
    const o = parse(original);
    const s = parse(stripClassfile(original));
    for (let i = 0; i < o.fields.length; i++) {
      if (o.fields[i].attrNames.includes("ConstantValue")) {
        expect(s.fields[i].attrNames).toContain("ConstantValue");
      }
    }
  });

  it("strip output is itself re-strippable (idempotent)", () => {
    const once = stripClassfile(scannerBytes());
    const twice = stripClassfile(once);
    expect(twice).toEqual(once);
  });

  it("output starts with the CAFEBABE magic and has a valid trailing cursor", () => {
    const s = stripClassfile(scannerBytes());
    expect(s[0]).toBe(0xca);
    expect(s[1]).toBe(0xfe);
    expect(s[2]).toBe(0xba);
    expect(s[3]).toBe(0xbe);
    // parse() throws on trailing bytes — this call is the real assertion.
    parse(s);
  });

  it("isModuleInfo is false for ordinary classes", () => {
    expect(isModuleInfo(scannerBytes())).toBe(false);
    expect(isModuleInfo(arrayListBytes())).toBe(false);
  });
});
