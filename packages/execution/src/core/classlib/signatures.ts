// Decoder for class-level generic signatures (JVMS §4.7.9.1,
// ClassSignature grammar). Narrow in scope: we only parse what appears
// in the `Signature` attribute on a `ClassFile`, not method or field
// signatures — those will be added in phase 3 alongside member
// autocomplete.
//
// Grammar (simplified, class-level only):
//
//   ClassSignature     = [ TypeParameters ] SuperclassSig { SuperinterfaceSig }
//   TypeParameters     = '<' TypeParameter+ '>'
//   TypeParameter      = Identifier ClassBound { InterfaceBound }
//   ClassBound         = ':' [ ReferenceTypeSig ]
//   InterfaceBound     = ':' ReferenceTypeSig
//   ClassTypeSig       = 'L' { Ident '/' } Ident [ TypeArgs ]
//                        { '.' Ident [ TypeArgs ] } ';'
//   TypeArgs           = '<' TypeArg+ '>'
//   TypeArg            = '*' | [ '+' | '-' ] ReferenceTypeSig
//   ReferenceTypeSig   = ClassTypeSig | TypeVarSig | ArrayTypeSig
//   TypeVarSig         = 'T' Ident ';'
//   ArrayTypeSig       = '[' JavaTypeSig
//   JavaTypeSig        = ReferenceTypeSig | BaseType
//   BaseType           = 'B' | 'C' | 'D' | 'F' | 'I' | 'J' | 'S' | 'Z'
//
// Output: a plain object shape the renderer in `@week0/editor`
// consumes. We don't render straight to markdown here so the data is
// testable without the editor package.

export type SignatureDecoded = {
  typeParameters: readonly TypeParameter[];
  superclass?: ReferenceType;
  superinterfaces: readonly ReferenceType[];
};

export type TypeParameter = {
  name: string;
  /** Upper bounds, in source order. The first entry is the class
   *  bound (possibly `java.lang.Object`, in which case we drop it on
   *  rendering); the rest are interface bounds. */
  bounds: readonly ReferenceType[];
};

export type ReferenceType =
  | { kind: "class"; internalName: string; args: readonly TypeArg[] }
  | { kind: "variable"; name: string }
  | { kind: "array"; element: JavaType };

export type JavaType =
  | ReferenceType
  | { kind: "base"; descriptor: "B" | "C" | "D" | "F" | "I" | "J" | "S" | "Z" };

export type TypeArg =
  | { kind: "wildcard" }
  | { kind: "bounded"; bound: "+" | "-"; type: ReferenceType }
  | { kind: "type"; type: ReferenceType };

class Parser {
  constructor(
    private readonly input: string,
    private pos = 0,
  ) {}

  private peek(): string | undefined {
    return this.input[this.pos];
  }

  private expect(c: string): void {
    const got = this.input[this.pos];
    if (got !== c) {
      throw new Error(
        `signature parse: expected ${c} at pos ${this.pos}, got ${got ?? "<eof>"}`,
      );
    }
    this.pos++;
  }

  private consume(): string {
    const c = this.input[this.pos];
    if (c === undefined) throw new Error("signature parse: unexpected eof");
    this.pos++;
    return c;
  }

  parseClassSignature(): SignatureDecoded {
    const typeParameters: TypeParameter[] = [];
    if (this.peek() === "<") {
      this.pos++;
      while (this.peek() !== ">")
        typeParameters.push(this.parseTypeParameter());
      this.expect(">");
    }
    const superclass = this.parseClassTypeSig();
    const superinterfaces: ReferenceType[] = [];
    while (this.pos < this.input.length) {
      superinterfaces.push(this.parseClassTypeSig());
    }
    return { typeParameters, superclass, superinterfaces };
  }

  parseTypeParameter(): TypeParameter {
    // Identifier runs until ':'.
    const start = this.pos;
    while (this.input[this.pos] !== ":") this.pos++;
    const name = this.input.slice(start, this.pos);
    const bounds: ReferenceType[] = [];
    // ClassBound
    this.expect(":");
    if (this.peek() !== ":" && this.peek() !== ">") {
      bounds.push(this.parseReferenceTypeSig());
    }
    // InterfaceBounds
    while (this.peek() === ":") {
      this.pos++;
      bounds.push(this.parseReferenceTypeSig());
    }
    return { name, bounds };
  }

  parseReferenceTypeSig(): ReferenceType {
    const c = this.peek();
    if (c === "L") return this.parseClassTypeSig();
    if (c === "T") return this.parseTypeVarSig();
    if (c === "[") return this.parseArrayTypeSig();
    throw new Error(
      `signature parse: expected reference type at pos ${this.pos}, got ${c ?? "<eof>"}`,
    );
  }

  parseClassTypeSig(): {
    kind: "class";
    internalName: string;
    args: TypeArg[];
  } {
    this.expect("L");
    // Name: Identifier ('/' Identifier)* — read until '<' or ';' or '.'.
    const start = this.pos;
    while (
      this.input[this.pos] !== "<" &&
      this.input[this.pos] !== ";" &&
      this.input[this.pos] !== "."
    ) {
      if (this.pos >= this.input.length) {
        throw new Error("signature parse: unterminated class type");
      }
      this.pos++;
    }
    const internalName = this.input.slice(start, this.pos);
    const args = this.peek() === "<" ? this.parseTypeArgs() : [];
    // Inner-class suffixes (`.Foo` / `.Foo<T>`) get joined into the
    // internal name via `$` so lookups by internal name match the
    // classfile name (e.g. `Map$Entry`). JVMS allows multiple suffixes
    // for arbitrarily nested inner classes.
    let composite = internalName;
    let finalArgs = args;
    while (this.peek() === ".") {
      this.pos++;
      const nameStart = this.pos;
      while (
        this.input[this.pos] !== "<" &&
        this.input[this.pos] !== ";" &&
        this.input[this.pos] !== "."
      ) {
        this.pos++;
      }
      const inner = this.input.slice(nameStart, this.pos);
      composite = `${composite}$${inner}`;
      finalArgs = this.peek() === "<" ? this.parseTypeArgs() : [];
    }
    this.expect(";");
    return { kind: "class", internalName: composite, args: finalArgs };
  }

  parseTypeVarSig(): { kind: "variable"; name: string } {
    this.expect("T");
    const start = this.pos;
    while (this.input[this.pos] !== ";") this.pos++;
    const name = this.input.slice(start, this.pos);
    this.expect(";");
    return { kind: "variable", name };
  }

  parseArrayTypeSig(): { kind: "array"; element: JavaType } {
    this.expect("[");
    return { kind: "array", element: this.parseJavaTypeSig() };
  }

  parseJavaTypeSig(): JavaType {
    const c = this.peek();
    switch (c) {
      case "L":
      case "T":
      case "[":
        return this.parseReferenceTypeSig();
      case "B":
      case "C":
      case "D":
      case "F":
      case "I":
      case "J":
      case "S":
      case "Z":
        this.pos++;
        return { kind: "base", descriptor: c };
      default:
        throw new Error(
          `signature parse: expected java type at pos ${this.pos}, got ${c ?? "<eof>"}`,
        );
    }
  }

  parseTypeArgs(): TypeArg[] {
    this.expect("<");
    const args: TypeArg[] = [];
    while (this.peek() !== ">") {
      if (this.peek() === "*") {
        this.pos++;
        args.push({ kind: "wildcard" });
      } else if (this.peek() === "+" || this.peek() === "-") {
        const bound = this.consume() as "+" | "-";
        const type = this.parseReferenceTypeSig();
        args.push({ kind: "bounded", bound, type });
      } else {
        args.push({ kind: "type", type: this.parseReferenceTypeSig() });
      }
    }
    this.expect(">");
    return args;
  }
}

/** Parse a class-level generic signature. Returns `null` if the input
 *  doesn't parse — we don't want a malformed signature to crash the
 *  session. */
export function decodeClassSignature(sig: string): SignatureDecoded | null {
  try {
    const p = new Parser(sig);
    return p.parseClassSignature();
  } catch {
    return null;
  }
}

/** Convert an internal name (`java/util/Map$Entry`) to the source form
 *  (`java.util.Map.Entry`). Inner-class dollars become dots. */
export function internalToSource(internal: string): string {
  return internal.replace(/\//g, ".").replace(/\$/g, ".");
}

const BASE_TYPE_NAMES: Record<string, string> = {
  B: "byte",
  C: "char",
  D: "double",
  F: "float",
  I: "int",
  J: "long",
  S: "short",
  Z: "boolean",
};

/** Render a parsed `JavaType` back to Java source form. */
export function renderJavaType(t: JavaType): string {
  if (t.kind === "base") return BASE_TYPE_NAMES[t.descriptor] ?? "?";
  if (t.kind === "variable") return t.name;
  if (t.kind === "array") return `${renderJavaType(t.element)}[]`;
  const name = internalToSource(t.internalName);
  if (t.args.length === 0) return name;
  return `${name}<${t.args.map(renderTypeArg).join(", ")}>`;
}

export function renderTypeArg(a: TypeArg): string {
  if (a.kind === "wildcard") return "?";
  if (a.kind === "bounded") {
    const keyword = a.bound === "+" ? "extends" : "super";
    return `? ${keyword} ${renderJavaType(a.type)}`;
  }
  return renderJavaType(a.type);
}

/** Render a type parameter: `E extends List<String> & Comparable<E>`.
 *  Drops the implicit `java.lang.Object` class bound. */
export function renderTypeParameter(p: TypeParameter): string {
  const meaningfulBounds = p.bounds.filter(
    (b) => !(b.kind === "class" && b.internalName === "java/lang/Object"),
  );
  if (meaningfulBounds.length === 0) return p.name;
  return `${p.name} extends ${meaningfulBounds.map(renderJavaType).join(" & ")}`;
}
