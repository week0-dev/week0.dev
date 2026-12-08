// Bodyless-stub emitter for JVM classfiles.
//
// teavm-javac resolves user source against classfile *signatures*: it
// needs constant pool entries, access flags, this/super/interfaces,
// field descriptors + their generic Signature + ConstantValue, and
// method descriptors + their generic Signature + Exceptions. It does
// NOT need bytecode bodies (Code attributes). Shipping only the
// signature-bearing slice shrinks a ~5-8 MB Corretto java.base classlib
// to ~500 KB gzipped.
//
// Reference: JVMS §4 (Class File Format). We parse the fixed-shape
// header + constant pool to learn attribute names, then re-emit the
// whole file byte-for-byte except for attribute lists at method,
// field, and class level, which are filtered.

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

// Attribute-name allowlists. Everything else gets dropped.
//
// Method-level: javac needs access flags + name + descriptor to pick the
// right overload. Signature carries generics. Exceptions lists checked
// exceptions a caller must handle. MethodParameters names parameters
// (useful for "did you mean…" diagnostics; cheap). AnnotationDefault
// lets annotation values compile. Annotation attrs preserve @Deprecated
// etc.
const METHOD_KEEP = new Set([
  "Signature",
  "Exceptions",
  "MethodParameters",
  "AnnotationDefault",
  "RuntimeVisibleAnnotations",
  "RuntimeInvisibleAnnotations",
  "RuntimeVisibleParameterAnnotations",
  "RuntimeInvisibleParameterAnnotations",
  "RuntimeVisibleTypeAnnotations",
  "RuntimeInvisibleTypeAnnotations",
  "Deprecated",
  "Synthetic",
]);

const FIELD_KEEP = new Set([
  "ConstantValue",
  "Signature",
  "RuntimeVisibleAnnotations",
  "RuntimeInvisibleAnnotations",
  "RuntimeVisibleTypeAnnotations",
  "RuntimeInvisibleTypeAnnotations",
  "Deprecated",
  "Synthetic",
]);

const CLASS_KEEP = new Set([
  "Signature",
  "InnerClasses",
  "EnclosingMethod",
  "NestHost",
  "NestMembers",
  "PermittedSubclasses",
  "Record",
  "RuntimeVisibleAnnotations",
  "RuntimeInvisibleAnnotations",
  "RuntimeVisibleTypeAnnotations",
  "RuntimeInvisibleTypeAnnotations",
  "Deprecated",
  "Synthetic",
]);

type Cursor = { readonly bytes: Uint8Array; pos: number };

function u1(c: Cursor): number {
  return c.bytes[c.pos++] ?? 0;
}
function u2(c: Cursor): number {
  const hi = c.bytes[c.pos++] ?? 0;
  const lo = c.bytes[c.pos++] ?? 0;
  return (hi << 8) | lo;
}
function u4(c: Cursor): number {
  const a = c.bytes[c.pos++] ?? 0;
  const b = c.bytes[c.pos++] ?? 0;
  const d = c.bytes[c.pos++] ?? 0;
  const e = c.bytes[c.pos++] ?? 0;
  return a * 0x1000000 + ((b << 16) | (d << 8) | e);
}

/** Walk the constant pool. Returns an index → UTF-8-string map for
 *  CONSTANT_Utf8 entries (used to resolve attribute names). */
function parseConstantPool(c: Cursor, count: number): Map<number, string> {
  const utf8s = new Map<number, string>();
  let i = 1;
  while (i < count) {
    const tag = u1(c);
    switch (tag) {
      case CP_UTF8: {
        const length = u2(c);
        const bytes = c.bytes.subarray(c.pos, c.pos + length);
        utf8s.set(i, new TextDecoder("utf-8").decode(bytes));
        c.pos += length;
        break;
      }
      case CP_INTEGER:
      case CP_FLOAT:
      case CP_FIELDREF:
      case CP_METHODREF:
      case CP_INTERFACEMETHODREF:
      case CP_NAMEANDTYPE:
      case CP_DYNAMIC:
      case CP_INVOKEDYNAMIC:
        c.pos += 4;
        break;
      case CP_LONG:
      case CP_DOUBLE:
        c.pos += 8;
        i++; // long/double take two cp slots
        break;
      case CP_CLASS:
      case CP_STRING:
      case CP_METHODTYPE:
      case CP_MODULE:
      case CP_PACKAGE:
        c.pos += 2;
        break;
      case CP_METHODHANDLE:
        c.pos += 3;
        break;
      default:
        throw new Error(`unknown constant pool tag ${tag} at index ${i}`);
    }
    i++;
  }
  return utf8s;
}

/** Copy a byte range from `src` into `out`, returning the new write
 *  cursor. */
function copyRange(
  src: Uint8Array,
  from: number,
  to: number,
  out: Uint8Array,
  writeAt: number,
): number {
  out.set(src.subarray(from, to), writeAt);
  return writeAt + (to - from);
}

type AttrSpan = { nameIndex: number; start: number; end: number };

/** Scan an attribute table starting at `c.pos`, advancing past it, and
 *  return span metadata for each attribute. */
function scanAttributes(c: Cursor, count: number): AttrSpan[] {
  const spans: AttrSpan[] = [];
  for (let i = 0; i < count; i++) {
    const start = c.pos;
    const nameIndex = u2(c);
    const length = u4(c);
    c.pos += length;
    spans.push({ nameIndex, start, end: c.pos });
  }
  return spans;
}

/** Filter attribute spans against a name allowlist. */
function filterAttrs(
  spans: AttrSpan[],
  utf8s: Map<number, string>,
  keep: Set<string>,
): AttrSpan[] {
  return spans.filter((s) => {
    const name = utf8s.get(s.nameIndex);
    return name !== undefined && keep.has(name);
  });
}

export function stripClassfile(input: Uint8Array): Uint8Array {
  const c: Cursor = { bytes: input, pos: 0 };
  const magic = u4(c);
  if (magic !== 0xcafebabe) {
    throw new Error(`not a classfile (magic=${magic.toString(16)})`);
  }
  // minor + major
  c.pos += 4;
  const cpCount = u2(c);
  const cpStart = c.pos;
  const utf8s = parseConstantPool(c, cpCount);
  const cpEnd = c.pos;

  // access_flags, this_class, super_class
  c.pos += 6;

  const ifcsCount = u2(c);
  c.pos += 2 * ifcsCount;

  // Fields
  const fieldsStart = c.pos;
  const fieldsCount = u2(c);
  type Member = {
    headerStart: number; // start of the u2 access_flags
    headerEnd: number; // end of name_index + descriptor_index
    keptAttrs: AttrSpan[];
  };
  const fields: Member[] = [];
  for (let i = 0; i < fieldsCount; i++) {
    const headerStart = c.pos;
    // access_flags, name_index, descriptor_index (6 bytes total)
    c.pos += 6;
    const headerEnd = c.pos;
    const attrCount = u2(c);
    const spans = scanAttributes(c, attrCount);
    fields.push({
      headerStart,
      headerEnd,
      keptAttrs: filterAttrs(spans, utf8s, FIELD_KEEP),
    });
  }
  const _fieldsEnd = c.pos;
  void _fieldsEnd;
  void fieldsStart;

  // Methods
  const methods: Member[] = [];
  const methodsCount = u2(c);
  for (let i = 0; i < methodsCount; i++) {
    const headerStart = c.pos;
    c.pos += 6;
    const headerEnd = c.pos;
    const attrCount = u2(c);
    const spans = scanAttributes(c, attrCount);
    methods.push({
      headerStart,
      headerEnd,
      keptAttrs: filterAttrs(spans, utf8s, METHOD_KEEP),
    });
  }

  // Class-level attributes
  const classAttrCount = u2(c);
  const classAttrs = scanAttributes(c, classAttrCount);
  const keptClassAttrs = filterAttrs(classAttrs, utf8s, CLASS_KEEP);

  // Compute output size.
  // Preamble: magic (4) + minor+major (4) + cp_count (2) + cp + 6 (access/this/super)
  //           + 2 (ifcs_count) + 2*ifcs
  const preambleEnd = cpEnd + 6 + 2 + 2 * ifcsCount;

  let outSize = preambleEnd;
  // fields_count + each field header + attr_count + kept attrs
  outSize += 2;
  for (const f of fields) {
    outSize += 6 + 2;
    for (const a of f.keptAttrs) outSize += a.end - a.start;
  }
  // methods
  outSize += 2;
  for (const m of methods) {
    outSize += 6 + 2;
    for (const a of m.keptAttrs) outSize += a.end - a.start;
  }
  // class attrs
  outSize += 2;
  for (const a of keptClassAttrs) outSize += a.end - a.start;

  const out = new Uint8Array(outSize);
  let w = 0;

  // Preamble verbatim.
  w = copyRange(input, 0, preambleEnd, out, w);

  // Downgrade classfile version to Java 21 (major 65, minor 0). The
  // runtime JDK is Corretto 25 (version 69), but teavm-javac is pinned
  // to Java 21 and refuses to read classfile 66+. Since we emit
  // signature-only stubs (no Code, no bytecode-dependent attributes
  // beyond what teavm-javac already accepts), downgrading the header
  // version keeps teavm-javac happy — it only parses pool entries and
  // attribute names, not bytecode semantics. Written at offset 4 (two
  // u16s: minor_version, major_version) over the bytes we just copied.
  out[4] = 0x00;
  out[5] = 0x00;
  out[6] = 0x00;
  out[7] = 0x41;

  // Fields
  out[w++] = (fieldsCount >> 8) & 0xff;
  out[w++] = fieldsCount & 0xff;
  for (const f of fields) {
    w = copyRange(input, f.headerStart, f.headerEnd, out, w);
    const n = f.keptAttrs.length;
    out[w++] = (n >> 8) & 0xff;
    out[w++] = n & 0xff;
    for (const a of f.keptAttrs) {
      w = copyRange(input, a.start, a.end, out, w);
    }
  }

  // Methods
  out[w++] = (methodsCount >> 8) & 0xff;
  out[w++] = methodsCount & 0xff;
  for (const m of methods) {
    w = copyRange(input, m.headerStart, m.headerEnd, out, w);
    const n = m.keptAttrs.length;
    out[w++] = (n >> 8) & 0xff;
    out[w++] = n & 0xff;
    for (const a of m.keptAttrs) {
      w = copyRange(input, a.start, a.end, out, w);
    }
  }

  // Class attributes
  const nc = keptClassAttrs.length;
  out[w++] = (nc >> 8) & 0xff;
  out[w++] = nc & 0xff;
  for (const a of keptClassAttrs) {
    w = copyRange(input, a.start, a.end, out, w);
  }

  if (w !== outSize) {
    throw new Error(
      `stripClassfile: size mismatch (wrote ${w}, expected ${outSize})`,
    );
  }
  return out;
}

/** True when the class is a `module-info.class`-shaped synthetic. The
 *  classfile has ACC_MODULE (0x8000) in access_flags and no useful
 *  signature surface for javac; drop it from compile classlibs. */
export function isModuleInfo(input: Uint8Array): boolean {
  if (input.length < 24) return false;
  // Skip magic + minor + major
  const c: Cursor = { bytes: input, pos: 8 };
  const cpCount = u2(c);
  parseConstantPool(c, cpCount);
  const access = u2(c);
  return (access & 0x8000) !== 0;
}
