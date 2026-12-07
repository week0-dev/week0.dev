// Classfile-header metadata extractor. Pulls from each classlib entry
// just enough to populate a symbol store: kind (class/interface/enum/
// record/annotation), modifiers (public/final/abstract/sealed/static),
// supertype, interfaces, and the raw generic Signature attribute string.
//
// Parses the fixed-size classfile header (JVMS §4.1) + the constant
// pool (§4.4) + the class-level attributes table (§4.7). Skips fields,
// methods, and attribute bodies except for Signature + Record +
// PermittedSubclasses + InnerClasses, which we need for kind/modifiers
// detection.
//
// Not a full classfile reader: method/field tables and their
// attributes are *skipped*, not parsed. Reads neither bytecode nor
// Code attributes. That's how this stays fast enough to run on every
// class in the JDK at session init.

import { walkClasslibTlv } from "./names";

export type ClassKind =
  "class" | "interface" | "enum" | "record" | "annotation";

export type ClasslibEntryMetadata = {
  /** Internal name (e.g. `java/util/Scanner`). */
  internalName: string;
  kind: ClassKind;
  /** Source-order modifier keywords: subset of `public`, `final`,
   *  `abstract`, `sealed`. `static` doesn't apply at class level in
   *  the classfile sense (nested classes carry it in InnerClasses). */
  modifiers: readonly string[];
  /** Internal name of the superclass. Absent for interfaces and for
   *  `java/lang/Object` itself. */
  superInternal?: string;
  /** Internal names of implemented interfaces. */
  interfacesInternal: readonly string[];
  /** Raw `Signature` attribute (JVMS §4.7.9) — a class-level generic
   *  signature string. Decoded on demand by the renderer. Absent when
   *  the class has no generic type parameters or generic super. */
  signatureRaw?: string;
};

// Access flag bits (JVMS §4.1 Table 4.1-B — class-level).
const ACC_PUBLIC = 0x0001;
const ACC_FINAL = 0x0010;
const ACC_INTERFACE = 0x0200;
const ACC_ABSTRACT = 0x0400;
const ACC_ANNOTATION = 0x2000;
const ACC_ENUM = 0x4000;
const ACC_MODULE = 0x8000;

// Constant-pool tag bytes (JVMS §4.4 Table 4.4-A).
const CP_UTF8 = 1;
const CP_INTEGER = 3;
const CP_FLOAT = 4;
const CP_LONG = 5;
const CP_DOUBLE = 6;
const CP_CLASS = 7;
const CP_STRING = 8;
const CP_FIELDREF = 9;
const CP_METHODREF = 10;
const CP_INTERFACEMETHODREF = 11;
const CP_NAMEANDTYPE = 12;
const CP_METHODHANDLE = 15;
const CP_METHODTYPE = 16;
const CP_DYNAMIC = 17;
const CP_INVOKEDYNAMIC = 18;
const CP_MODULE = 19;
const CP_PACKAGE = 20;

const utf8Decoder = new TextDecoder("utf-8");

type ParseState = {
  view: DataView;
  bytes: Uint8Array;
  offset: number;
};

function readU2(s: ParseState): number {
  const v = s.view.getUint16(s.offset, false);
  s.offset += 2;
  return v;
}

function readU4(s: ParseState): number {
  const v = s.view.getUint32(s.offset, false);
  s.offset += 4;
  return v;
}

function skip(s: ParseState, n: number): void {
  s.offset += n;
}

/** Parse the constant pool. Returns an array indexed from 1. Each
 *  entry is either a resolved string (for Utf8 and Class — we collapse
 *  Class to its name's string so later lookups are one hop) or `null`
 *  for entries we don't need.
 *
 *  JVMS §4.4.5 note: Long and Double take *two* cp slots; the slot
 *  after a Long/Double is unusable. We leave it as `null`.
 */
function parseConstantPool(s: ParseState, count: number): (string | null)[] {
  // Two-pass: first pass stores raw slot values; second pass resolves
  // Class → Utf8. Can't do single-pass because a Class entry's
  // name_index may point forward.
  type Raw =
    | { kind: "utf8"; value: string }
    | { kind: "class"; nameIndex: number }
    | null;
  const raw: Raw[] = new Array(count);
  raw[0] = null;
  for (let i = 1; i < count; i++) {
    const tag = s.bytes[s.offset];
    s.offset += 1;
    switch (tag) {
      case CP_UTF8: {
        const len = readU2(s);
        const value = utf8Decoder.decode(
          s.bytes.subarray(s.offset, s.offset + len),
        );
        s.offset += len;
        raw[i] = { kind: "utf8", value };
        break;
      }
      case CP_INTEGER:
      case CP_FLOAT:
        skip(s, 4);
        raw[i] = null;
        break;
      case CP_LONG:
      case CP_DOUBLE:
        skip(s, 8);
        raw[i] = null;
        raw[i + 1] = null;
        i += 1;
        break;
      case CP_CLASS:
        raw[i] = { kind: "class", nameIndex: readU2(s) };
        break;
      case CP_STRING:
      case CP_METHODTYPE:
      case CP_MODULE:
      case CP_PACKAGE:
        skip(s, 2);
        raw[i] = null;
        break;
      case CP_FIELDREF:
      case CP_METHODREF:
      case CP_INTERFACEMETHODREF:
      case CP_NAMEANDTYPE:
      case CP_DYNAMIC:
      case CP_INVOKEDYNAMIC:
        skip(s, 4);
        raw[i] = null;
        break;
      case CP_METHODHANDLE:
        skip(s, 3);
        raw[i] = null;
        break;
      default:
        throw new Error(
          `unknown constant pool tag ${tag} at offset ${s.offset - 1}`,
        );
    }
  }
  const resolved: (string | null)[] = new Array(count);
  resolved[0] = null;
  for (let i = 1; i < count; i++) {
    const r = raw[i];
    if (r === null) {
      resolved[i] = null;
    } else if (r.kind === "utf8") {
      resolved[i] = r.value;
    } else {
      const target = raw[r.nameIndex];
      resolved[i] = target && target.kind === "utf8" ? target.value : null;
    }
  }
  return resolved;
}

/** Skip the fields + methods tables, including their attribute bodies.
 *  See JVMS §4.5 (field_info) and §4.6 (method_info) — same shape:
 *  u2 access_flags, u2 name_index, u2 descriptor_index, u2 attrs_count,
 *  then attrs_count attribute_infos. Each attribute_info is
 *  u2 name_index, u4 length, u1 body[length]. */
function skipFieldsOrMethods(s: ParseState): void {
  const count = readU2(s);
  for (let i = 0; i < count; i++) {
    skip(s, 2 + 2 + 2); // access_flags + name_index + descriptor_index
    const attrsCount = readU2(s);
    for (let j = 0; j < attrsCount; j++) {
      skip(s, 2); // attribute_name_index
      const attrLen = readU4(s);
      skip(s, attrLen);
    }
  }
}

function accessFlagsToKind(flags: number, hasRecord: boolean): ClassKind {
  if ((flags & ACC_MODULE) !== 0) {
    // ACC_MODULE classes are module-info stubs; we treat them as a
    // kind so callers can filter. Keep the kind labels human-readable;
    // "class" is a fine catch-all.
    return "class";
  }
  if ((flags & ACC_ANNOTATION) !== 0) return "annotation";
  if ((flags & ACC_INTERFACE) !== 0) return "interface";
  if ((flags & ACC_ENUM) !== 0) return "enum";
  if (hasRecord) return "record";
  return "class";
}

function accessFlagsToModifiers(flags: number, isSealed: boolean): string[] {
  const mods: string[] = [];
  if ((flags & ACC_PUBLIC) !== 0) mods.push("public");
  // ACC_FINAL and ACC_ABSTRACT are mutually exclusive for non-interfaces.
  // Interfaces are implicitly abstract — omit the keyword for them.
  const isInterface = (flags & ACC_INTERFACE) !== 0;
  if ((flags & ACC_FINAL) !== 0) mods.push("final");
  if (!isInterface && (flags & ACC_ABSTRACT) !== 0) mods.push("abstract");
  if (isSealed) mods.push("sealed");
  return mods;
}

/** Parse a single classfile and extract metadata. Returns `null` if the
 *  bytes don't look like a valid classfile (magic mismatch, truncated).
 *  Doesn't throw on malformed input — the classlib might contain stub
 *  entries we want to skip silently. */
export function parseClassfileMetadata(
  classBytes: Uint8Array,
): ClasslibEntryMetadata | null {
  if (classBytes.byteLength < 10) return null;
  const view = new DataView(
    classBytes.buffer,
    classBytes.byteOffset,
    classBytes.byteLength,
  );
  const magic = view.getUint32(0, false);
  if (magic !== 0xcafebabe) return null;
  const s: ParseState = { view, bytes: classBytes, offset: 4 };
  skip(s, 2 + 2); // minor + major version
  try {
    const cpCount = readU2(s);
    const cp = parseConstantPool(s, cpCount);
    const accessFlags = readU2(s);
    const thisClass = readU2(s);
    const superClass = readU2(s);
    const interfacesCount = readU2(s);
    const interfaces: number[] = [];
    for (let i = 0; i < interfacesCount; i++) interfaces.push(readU2(s));
    skipFieldsOrMethods(s); // fields
    skipFieldsOrMethods(s); // methods
    const attrsCount = readU2(s);
    let signatureRaw: string | undefined;
    let hasRecord = false;
    let isSealed = false;
    for (let i = 0; i < attrsCount; i++) {
      const nameIndex = readU2(s);
      const attrLen = readU4(s);
      const attrStart = s.offset;
      const name = cp[nameIndex];
      if (name === "Signature" && attrLen >= 2) {
        const sigIndex = readU2(s);
        signatureRaw = cp[sigIndex] ?? undefined;
      } else if (name === "Record") {
        hasRecord = true;
      } else if (name === "PermittedSubclasses") {
        isSealed = true;
      }
      s.offset = attrStart + attrLen;
    }
    const thisName = cp[thisClass];
    if (!thisName) return null;
    const superName = cp[superClass] ?? undefined;
    const interfacesInternal: string[] = [];
    for (const ix of interfaces) {
      const n = cp[ix];
      if (n) interfacesInternal.push(n);
    }
    return {
      internalName: thisName,
      kind: accessFlagsToKind(accessFlags, hasRecord),
      modifiers: accessFlagsToModifiers(accessFlags, isSealed),
      superInternal: superName === "java/lang/Object" ? undefined : superName,
      interfacesInternal,
      signatureRaw,
    };
  } catch {
    // Malformed classfile — skip silently.
    return null;
  }
}

/** Walk the blob, yielding metadata for each entry. Entries whose
 *  classfile fails to parse are silently dropped. */
export function extractClasslibEntries(
  blob: Uint8Array,
): ClasslibEntryMetadata[] {
  const out: ClasslibEntryMetadata[] = [];
  for (const entry of walkClasslibTlv(blob)) {
    const meta = parseClassfileMetadata(entry.classBytes);
    if (meta) out.push(meta);
  }
  return out;
}
