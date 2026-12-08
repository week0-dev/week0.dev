import type { Component } from "solid-js";

const Preview: Component = () => (
  <>
    <p>
      This is example prose. Replace it with a real preview for this course.
      This TSX file replaces the prose-only MDX version so the "what you'll
      write" / "what you'll build" blocks can sit side-by-side.
    </p>
    <p>
      This is example prose. This is example prose. This is example prose. This
      is example prose. This is example prose. This is example prose.
    </p>

    <div class="not-prose my-6 grid grid-cols-1 gap-4 md:grid-cols-2">
      <section class="flex flex-col gap-2">
        <h3 class="font-mono text-xs uppercase tracking-wider text-foreground-subtle">
          What you'll write
        </h3>
        <pre class="overflow-x-auto rounded border border-app-border bg-editor-background p-4 text-xs leading-relaxed">
          <code>{`// This is example prose, in code form.
public class Main {
  public static void main(String[] args) {
    System.out.println("Replace me with a real snippet.");
  }
}`}</code>
        </pre>
      </section>

      <section class="flex flex-col gap-2">
        <h3 class="font-mono text-xs uppercase tracking-wider text-foreground-subtle">
          What you'll build
        </h3>
        <pre class="overflow-x-auto rounded border border-app-border bg-editor-background p-4 text-xs leading-relaxed">
          <code>{`// This is example prose, in code form.
int steps = 0;
while (!done()) {
  takeOne();
  steps++;
}`}</code>
        </pre>
      </section>
    </div>

    <p>
      This is example prose. This is example prose. This is example prose. This
      is example prose. This is example prose.
    </p>
  </>
);

export default Preview;
