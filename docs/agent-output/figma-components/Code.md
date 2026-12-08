# Code

- **Source:** packages/ui/src/Code/Code.tsx
- **Story:** packages/ui/src/Code/Code.stories.tsx
- **Public export:** `Code`
- **Variant axis (if any):** `language` (`java` | `markdown`) × `inline`
  (`false` | `true`)

## Variants

### java-block

- **Figma frame label:** `language=java, mode=block`
- **Approximate pixel size:** 560 × 220
- **Copy / text:**
  - body (from `JavaBlock` story):
    ```
    public class HelloWorld {
      // A classic first program.
      public static void main(String[] args) {
        String greeting = "Hello, world!";
        for (int i = 0; i < 3; i++) {
          System.out.println(greeting + " (" + i + ")");
        }
      }
    }
    ```
- **Colors (palette role names, NOT hex):**
  - background: `app.backgroundOffset`
  - default text: `app.foreground`
  - punctuation `{`, `}`, `(`, `)`, `;`, `,`: `app.foregroundMuted`
  - `public`, `class`, `static`, `void`, `int`, `for`: `token.keyword`
    (weight 600)
  - class name `HelloWorld` / type `String` / `String[]`: `token.type`
  - method name `main`, `println`: `token.function`
  - string literal `"Hello, world!"` and `" ("`, `")"`: `token.string`
  - number literal `0`, `3`: `token.number`
  - identifiers `args`, `greeting`, `i`: `token.variable`
  - operators `=`, `<`, `++`, `+`: `token.operator`
  - comment `// A classic first program.`: `token.comment` (italic)
- **Icons / vectors:** none
- **Notes:** monospace font, `white-space: pre`, horizontal scroll (not wrap),
  `tab-size: 2`, 16px padding, 6px radius.

### markdown-block

- **Figma frame label:** `language=markdown, mode=block`
- **Approximate pixel size:** 560 × 240
- **Copy / text:** full `markdownSample` from story (`# Variables in Java`
  through the final link line).
- **Colors:**
  - background: `app.backgroundOffset`
  - default text: `app.foreground`
  - `#` heading marker and heading title (`# Variables in Java`): `token.type`
  - `**` markers and bold run `**variable**`: default color but weight 700
  - bullet `-` punctuation: `app.foregroundMuted`
  - inline backtick code `` `int` ``, `` `double` ``, code fence ` ```java `:
    `token.comment` (prism maps `.code-snippet` to token.comment)
  - link `[the docs]` and URL: `token.operator` (prism `.url` role)
- **Icons / vectors:** none
- **Notes:** same container as java-block (`bg-background-offset`, 16px padding,
  rounded, scrollable).

### inline-java

- **Figma frame label:** `language=java, mode=inline`
- **Approximate pixel size:** auto × line-height (treat as text span)
- **Copy / text (from `InlineJava` story):**
  - surrounding prose: "Declare a counter with " … " before starting the loop."
  - code span: `int i = 0;`
- **Colors:**
  - pill background: `app.backgroundOffset`
  - `int`: `token.keyword`
  - `i`: `token.variable`
  - `0`: `token.number`
  - `=`, `;`: `token.operator` / `app.foregroundMuted`
- **Icons / vectors:** none
- **Notes:** rendered as `<code>` inside a `<p>`. Monospace, font-size `0.9em`
  of host text. Pill: 4px radius, horizontal padding `6px`, vertical `2px`. Part
  of a text run (inline).

### inline-markdown

- **Figma frame label:** `language=markdown, mode=inline`
- **Approximate pixel size:** auto × line-height
- **Copy / text (from `InlineMarkdown` story):**
  - surrounding prose: "Wrap a word in asterisks to make it bold: "
  - code span: `**like this**`
- **Colors:** pill background `app.backgroundOffset`; `**` markers get prism
  `.punctuation` (`app.foregroundMuted`); inner words get `app.foreground` with
  font-weight 700 via `.token.bold`.
- **Icons / vectors:** none
- **Notes:** same pill styling as inline-java.

### long-lines

- **Figma frame label:** `language=java, mode=block, state=long-lines`
- **Approximate pixel size:** 560 × 64 (showing horizontal overflow)
- **Copy / text (from `LongLines` story):**
  ```
  String reallyLongVariableName = "this line is intentionally very long so we can see how the block scrolls horizontally instead of wrapping and breaking the layout";
  ```
- **Colors:** `String` → `token.type`; `reallyLongVariableName` →
  `token.variable`; `=` → `token.operator`; the string literal → `token.string`;
  `;` → `app.foregroundMuted`.
- **Icons / vectors:** none
- **Notes:** demonstrates `overflow-x: auto` — in Figma render clipped on the
  right edge with a scrollbar hint.

## Public shape

Props (name — type — description):

- `children` — `string` — raw source text to highlight.
- `language` — `"java" | "markdown"` — prism grammar selector.
- `inline` — `boolean | undefined` — render as inline pill vs. block `<pre>`.
- `class` — `string | undefined` — extra classes appended to root.
