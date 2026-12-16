import { defineSnippet } from "@week0/metadata/define";

export const printfPadLeft = defineSnippet({
  title: "Printf: pad number (right-aligned)",
  description: "%Nd reserves N characters and pads with spaces on the left.",
  language: "java",
  group: "Printf",
  body: [
    'System.out.printf("%5d\\n", 42);   // "   42"',
    'System.out.printf("%5d\\n", 1234); // " 1234"',
  ],
});

export const printfPadRight = defineSnippet({
  title: "Printf: pad number (left-aligned)",
  description: "The minus flag flips padding to the right side.",
  language: "java",
  group: "Printf",
  body: [
    'System.out.printf("%-5d|\\n", 42);   // "42   |"',
    'System.out.printf("%-5d|\\n", 1234); // "1234 |"',
  ],
});

export const printfPadZero = defineSnippet({
  title: "Printf: zero-pad number",
  description: "The 0 flag pads with zeros instead of spaces.",
  language: "java",
  group: "Printf",
  body: [
    'System.out.printf("%05d \\n", 42);   // "00042 "',
    'System.out.printf("%05d \\n", 1234); // "01234 "',
  ],
});

export const printfFloatPrecision = defineSnippet({
  title: "Printf: fixed decimal places",
  description: "%.Nf rounds the number to N decimal places.",
  language: "java",
  group: "Printf",
  body: [
    'System.out.printf("%.2f \\n", 3.14159); // "3.14 "',
    'System.out.printf("%.4f \\n", 3.14159); // "3.1416 "',
  ],
});

export const printfFloatPad = defineSnippet({
  title: "Printf: pad float with precision",
  description:
    "Combine width and precision: %W.Nf - W total characters, N decimals.",
  language: "java",
  group: "Printf",
  body: [
    'System.out.printf("%8.2f \\n", 3.14159);  // "    3.14 "',
    'System.out.printf("%-8.2f| \\n", 3.14159); // "3.14    | "',
  ],
});

export const stringFormatPad = defineSnippet({
  title: "String.format: padded number",
  description:
    "Same format specifiers as printf, but returns the formatted text as a String instead of printing it.",
  language: "java",
  group: "Printf",
  body: [
    'String s = String.format("%6d", 42); // "    42"',
    "System.out.println(s);",
  ],
});
