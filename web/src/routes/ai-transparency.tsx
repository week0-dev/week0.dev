import { createFileRoute } from "@tanstack/solid-router";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";

export const Route = createFileRoute("/ai-transparency")({
  component: AITransparency,
});

function AITransparency() {
  return (
    <>
      <TopBar />
      <main>
        <div class="mx-auto max-w-3xl space-y-10 px-6 py-12">
          <section class="space-y-3">
            <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">
              AI Transparency
            </h1>

            <section class="space-y-3 border-t border-background-offset pt-8">
              <h2 class="text-xl font-semibold tracking-tight">The rules</h2>
              <ul class="list-disc space-y-2 pl-6 text-foreground-muted">
                <li>
                  All lesson content is written by a real human. I write the
                  prose, I voice the lessons, and I demonstrate them in the
                  editor. If I don't feel like a student could reasonably follow
                  it, I rework it.
                </li>
                <li>
                  For writing, AI may be used in a limited editorial capacity,
                  critiques on conciseness and structure, or "this sentence
                  sounds clunky, what are 5 ways to write this?"
                </li>
                <li>
                  Where I dip into anything complicated, I provide links to
                  available high-quality public resources, and do the due
                  diligence on my side to make sure of accuracy.
                </li>
              </ul>
            </section>

            <p class="text-foreground-muted">
              I use AI for development pretty heavily in my current workflows.
              Within the past year the tools have gone from useful autocomplete
              to developer in a pocket. To be honest I struggled with this for a
              bit, it felt like the skills I had built had been devalued, and I
              still sometimes feel that way. I know I'm not the only one in the
              programming world who feels that. I think that AI coding has given
              skilled developers the ability to move faster than ever before.
              Taking a open source rust wasm interpreter and putting it on the
              browser with custom class file parsing, dependency management etc
              is the kind of thing that I could do on my own, but would take
              weeks instead of a few days. There are many valid reasons to have
              issues with the the pervasiveness of AI code generation models in
              modern software development. I respect those who draw a line in
              the sand. You accept tradeoffs when you use AI generation models.
            </p>

            <p class="text-foreground-muted">
              For me, for my goals, if it's a choice between providing a
              valuable resource to students or drawing that line, I chose to
              build the resource.
            </p>

            <p class="text-foreground-muted">
              The biggest risk when building a resource like this with AI
              assistance, is that you lose your voice. I know what it looks like
              to try and explain how to program a tank drive to a student who
              has never written a line of Java before. I know what it's like
              when a student has a thread deadlock in their code in the middle
              of their FTC pit at worlds. I do not want to lose that knowledge,
              in exchange for a hyper-polished AI output.
            </p>

            <p class="text-foreground-muted">
              For that reason I have drawn a line in the sand. I write all the
              lessons. I voice them, I demonstrate them in the editor. If I
              don't feel like a student could reasonably follow it, I rework it.
              Would AI generate cleaner text? Probably. Would AI make writing a
              course on a concept I haven't used in awhile easier? Also yes. But
              I'd lose the whole stated purpose of this course in the process.
            </p>

            <p class="text-foreground-muted">
              That being said, that's the only line in the sand.
            </p>

            <p class="text-foreground-muted">
              For coding tasks, the reasoning is easier, if I need to see what
              files in the currently Alpha WPILib need to get substituted in
              order to run in the simulator? That's a task that's much faster
              for an AI. If I want to see 20 different ways of architecting the
              landing page so I can pick and choose the features that convey
              what I actually want to students, that's a good job for AI. Using
              tools to skip that effort grants me the time to spend actually on
              the content.
            </p>
            <a
              href="mailto:contact@kennan.dev"
              class="text-foreground-muted underline"
            >
              contact@kennan.dev
            </a>
          </section>
        </div>
        <Footer />
      </main>
    </>
  );
}
