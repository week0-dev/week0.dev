import { defineSnippet } from "@week0/metadata/define";

export const mainClass = defineSnippet({
  title: "Main Class",
  description:
    "You use this any time you want to define the start of your program.",
  language: "java",
  group: "Main class",
  body: [
    "public class Main {",
    "\tpublic static void main(String[] args) {",
    "\t\t// your code here",
    "\t}",
    "}",
  ],
});

export const println = defineSnippet({
  title: "Print a line",
  description:
    "Prints a value to the console, followed by a newline. Anything you pass in is converted to text first.",
  language: "java",
  group: "Main class",
  body: ['System.out.println("Hello, world!");'],
});
