import { Code } from "@week0/ui";
import type { Component } from "solid-js";

const Preview: Component = () => (
  <>
    <p>
      At this point in the course you've already programmed your first robot in
      our simulator. The goal of this unit is to introduce you to some of the
      more complicated java features, as well as to explain where in robot code
      you'll use them. Typically we'll work in a stripped down Java environment,
      then implement it in a robot codebase.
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
