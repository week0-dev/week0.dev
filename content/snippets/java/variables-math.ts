import { defineSnippet } from "@week0/metadata/define";

export const intVariable = defineSnippet({
  title: "Integer variable",
  description: "A whole number. No decimal places.",
  language: "java",
  group: "Variables & math",
  body: ["int count = 7;"],
});

export const intArithmetic = defineSnippet({
  title: "Integer arithmetic",
  description:
    "Integer division drops the remainder. Use % to get just the remainder.",
  language: "java",
  group: "Variables & math",
  body: [
    "int a = 10;",
    "int b = 3;",
    "int sum = a + b;",
    "int product = a * b;",
    "int quotient = a / b; // 3 (integer division)",
    "int remainder = a % b; // 1",
  ],
});

export const intParseString = defineSnippet({
  title: "Parse String to int",
  description: 'Turn a string like "42" into the number 42.',
  language: "java",
  group: "Variables & math",
  body: ['int n = Integer.parseInt("42");'],
});

export const doubleVariable = defineSnippet({
  title: "Double variable",
  description:
    "A number with a decimal point. Use this when int isn't precise enough.",
  language: "java",
  group: "Variables & math",
  body: ["double pi = 3.14159;"],
});

export const floatVariable = defineSnippet({
  title: "Float variable",
  description:
    "A smaller decimal number. You rarely need this over double - it's here for completeness.",
  language: "java",
  group: "Variables & math",
  body: ["float ratio = 0.5f; // f suffix for float literals"],
});

export const doubleArithmetic = defineSnippet({
  title: "Floating-point arithmetic",
  description:
    "Math on decimals. Math.pow and Math.sqrt cover powers and roots.",
  language: "java",
  group: "Variables & math",
  body: [
    "double x = 7.0;",
    "double y = 2.0;",
    "double quotient = x / y; // 3.5",
    "double power = Math.pow(x, 2); // 49.0",
    "double root = Math.sqrt(x); // 2.6457...",
  ],
});

export const intToDouble = defineSnippet({
  title: "Cast int to double",
  description:
    "Force integer math to produce a decimal result by casting one side to double first.",
  language: "java",
  group: "Variables & math",
  body: ["int a = 7;", "int b = 2;", "double result = (double) a / b; // 3.5"],
});

export const doubleToInt = defineSnippet({
  title: "Cast double to int",
  description:
    "Drop the decimal part. Casting truncates, use Math.round if you want to round instead.",
  language: "java",
  group: "Variables & math",
  body: [
    "double value = 9.75;",
    "int truncated = (int) value; // 9 (drops decimal)",
    "int rounded = (int) Math.round(value); // 10",
  ],
});
