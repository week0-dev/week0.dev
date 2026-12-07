// Typedef renderer: build the markdown block used by both the
// Monaco hover provider and the completion item's `documentation`
// field. One source of truth for the formatting so the two surfaces
// never drift.
//
// Output shape (markdown):
//
//   ```java
//   public final class java.util.Scanner
//       implements Iterator<String>, Closeable
//   ```
//   *from classlib*
//
// Multi-line wrap uses four-space indent for the `extends` /
// `implements` clauses — matches VS Code's Java extension style.

import {
  decodeClassSignature,
  internalToSource,
  renderJavaType,
  renderTypeParameter,
} from "@week0/execution/classlib";
import type { ClassEntry } from "./store";

const KIND_KEYWORD: Record<string, string> = {
  class: "class",
  interface: "interface",
  enum: "enum",
  record: "record",
  annotation: "@interface",
};

export function renderTypedef(entry: ClassEntry): string {
  const header = buildHeader(entry);
  const footer = entry.source === "user" ? "user-defined" : "classlib";
  const parts = ["```java", header, "```"];
  if (entry.javadoc) parts.push("", entry.javadoc);
  parts.push(`*${footer}*`);
  return parts.join("\n");
}

function buildHeader(entry: ClassEntry): string {
  const tokens: string[] = [];
  if (entry.modifiers) tokens.push(...entry.modifiers);
  if (entry.kind) tokens.push(KIND_KEYWORD[entry.kind] ?? "class");
  tokens.push(entry.fqcn);

  // Three sources, in order of preference:
  //   1. extendsSource / implementsSource — from the tree-sitter user
  //      source walk; carries source-form generics verbatim.
  //   2. decoded Signature attribute — classfile-side, decodes to
  //      source-form with internal→source name mapping.
  //   3. superInternal / interfacesInternal — classfile-side when the
  //      class has no generic signature.
  let paramsClause = "";
  let extendsClause = "";
  let implementsClause = "";

  if (entry.extendsSource || entry.implementsSource) {
    if (entry.extendsSource) {
      extendsClause = ` extends ${entry.extendsSource}`;
    }
    if (entry.implementsSource && entry.implementsSource.length > 0) {
      implementsClause = ` implements ${entry.implementsSource.join(", ")}`;
    }
  } else {
    const decoded = entry.signatureRaw
      ? decodeClassSignature(entry.signatureRaw)
      : null;
    if (decoded) {
      if (decoded.typeParameters.length > 0) {
        paramsClause = `<${decoded.typeParameters.map(renderTypeParameter).join(", ")}>`;
      }
      if (
        decoded.superclass &&
        !(
          decoded.superclass.kind === "class" &&
          decoded.superclass.internalName === "java/lang/Object"
        )
      ) {
        extendsClause = ` extends ${renderJavaType(decoded.superclass)}`;
      }
      if (decoded.superinterfaces.length > 0) {
        implementsClause = ` implements ${decoded.superinterfaces
          .map(renderJavaType)
          .join(", ")}`;
      }
    } else {
      if (entry.superInternal) {
        extendsClause = ` extends ${internalToSource(entry.superInternal)}`;
      }
      if (entry.interfacesInternal && entry.interfacesInternal.length > 0) {
        implementsClause = ` implements ${entry.interfacesInternal
          .map(internalToSource)
          .join(", ")}`;
      }
    }
  }

  const head = `${tokens.join(" ")}${paramsClause}`;
  // Wrap extends/implements onto their own line if either is present;
  // single-line declarations don't get an indent.
  if (!extendsClause && !implementsClause) return head;
  return `${head}\n   ${extendsClause}${implementsClause}`.trimEnd();
}
