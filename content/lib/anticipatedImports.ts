// Shared sets of FQCNs that code lessons spread into their
// `anticipatedImports` field. `java.lang.*` is implicit in Java and
// never appears here — Monaco's completion filter always includes it.

export const CORE_IMPORTS = [
  "java.util.Scanner",
  "java.util.List",
  "java.util.ArrayList",
  "java.util.Map",
  "java.util.HashMap",
  "java.util.Set",
  "java.util.HashSet",
] as const;
