import { Code } from "@week0/ui";
import type { Component } from "solid-js";

const Preview: Component = () => (
  <>
    <p>
      I teach you Java. Not "the bare minimum java to program a robot". Not just
      enough for you to fake your way through. I want you to come out of this
      course with a real understanding of the material. You won't just learn
      what a Class is, you'll learn why we use classes, when to use them, and
      perhaps more importantly, when not to use them.
    </p>
    <p>
      When you do start our next course on programming a tank drive, you'll feel
      more than ready, and can focus on just the parts that specific to robots.
      We'll also sneak in some general concepts that are super useful when
      you're programming robots
    </p>

    <div class="not-prose mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
      <section class="flex flex-col gap-2">
        <h3 class="text-sm">You'll learn what this means</h3>
        <Code language="java" children="print here or something idk" />
      </section>

      <section class="flex flex-col gap-2">
        <h3 class="text-sm">You'll build this</h3>
        <Code
          language="java"
          children="showcase the scouting app (i haven't written it lol)"
        />
      </section>
    </div>
  </>
);

export default Preview;
