import { createFileRoute } from "@tanstack/solid-router";
import { FIRST, FirstCopyright, Info } from "@week0/ui";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";
import { aboutJsonLd } from "@week0/jsonld";
import { LOCALES } from "@week0/i18n";
import { reqLocale } from "@week0/i18n/server";
import { pageHead } from "~/lib/head/page-head";
import { currentOrigin } from "~/lib/head/current-origin";
import { content } from "@week0/content";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;
import ccLicense from "../../../LICENSES/CC-BY-NC-SA-4.0.txt?raw";
import mit0License from "../../../LICENSES/MIT-0.txt?raw";

const licenseFiles: Array<{ title: string; body: string }> = [
  { title: "Lesson content - CC BY-NC-SA 4.0", body: ccLicense },
  { title: "Starter code and platform - MIT-0", body: mit0License },
];

export const Route = createFileRoute("/about")({
  head: () =>
    pageHead({
      path: "/about",
      locales: LOCALES,
      title: `About - ${SITE_NAME}`,
      description: `About ${SITE_NAME} - a free, open-source robotics programming course for FIRST students.`,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: `About ${SITE_NAME}`,
      jsonld: aboutJsonLd({ origin: currentOrigin(), locale: reqLocale() }),
    }),
  component: About,
});

function About() {
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 pt-12 space-y-12 prose">
        <section class="space-y-4">
          <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">
            About week0.dev
          </h1>

          <p>
            This course teaches you everything you need to know to become a{" "}
            <FIRST /> programmer, and a good bit more. Don't feel rushed to
            learn all of it, especially not all at once. When you learn a
            concept, grab a robot and implement it. When you want to learn more,
            come back. Once you get confident, teach it to someone else; it'll
            teach you just as much as when you first saw the concept.
          </p>

          <p>
            This course does not require any robot and works entirely in the
            browser. Code here uses the real WPILib as the code on a real robot,
            and so taking what you work on here and putting it on your robot
            should be pretty frictionless. There are export buttons on every
            lesson.
          </p>
        </section>

        <section class="space-y-3 border-t border-background-offset pt-8">
          <h2 class="text-xl font-semibold tracking-tight">AI Usage</h2>
          <p class="text-foreground-muted">
            All articles are hand-written. For the full policy on how and where
            AI is used across the site, read{" "}
            <a
              href="/ai-transparency"
              class="underline underline-offset-4 hover:text-primary"
            >
              AI Transparency
            </a>
            .
          </p>
        </section>

        {/*        <section class="space-y-3 border-t border-background-offset pt-8">
          <h2 class="text-xl font-semibold tracking-tight">A letter</h2>
          <p>
            I still remember the first day I joined an FTC team. I was in 6th
            grade. I knew nothing about robotics but it sounded so cool to me I
            couldn't turn it down. I was the only member of that team of
            then-clueless middle schoolers with an interest in programming, and
            therefore, I was assigned "lead programmer" before I'd ever written
            a line of Java.
          </p>
          <p>
            My team's coach gave me a link to the intro to block programming
            PDF. I remember that day vividly. Our coach was running a parent
            meeting in the room, but since it was the only place with a
            computer, I sat in the back as quiet as possible. After 20 or so
            pages of the blandest PDF I had ever read, I had assembled my first
            ever robot program. I pressed play and in the middle of this quiet,
            serious meeting everyone heard a <i>BRRRRRRR</i> coming from my
            table. My hand flew to the stop button. I fully believed I would be
            in trouble for interrupting the meeting. Mid-sentence, my coach
            looked at me and just smiled.
          </p>
          <p>
            That year I learned the basics of Java. My only teachers were a
            group of high school seniors from another team in our space that
            would come over and fix my code when it was wrong.
          </p>
          <p>
            That experience worked for me because I was lucky enough to have the
            right adult and student mentors to get me started on my journey.
            They were great, and I still look back on those days fondly, but all
            of us were trying to figure it out pretty much on our own, and it
            took me years until I had reached what is covered by the end of our
            Intro to Java course. I think with a resource like this all of us
            would have learned much faster.
          </p>
          <p>
            Over the next few years programming grew from an interest to an
            obsession. I would stay up late into the night on my laptop hacking
            away on whatever interested me at the time. I moved around teams,
            first FTC 15982, then FTC 149, then FTC 701, before finally ending
            up on FTC 11329 I.C.E. Robotics and their FRC team FRC 3494 The
            Quadrangles.
          </p>
          <p>
            For me, this journey meant meandering around different disjointed
            online resources, failing miserably at dozens of projects, and
            somehow still learning something along the way.
          </p>
          <p>
            Over the years I've taught a lot of fellow students. I remember
            being on 701 and teaching two of my close friends what an if
            statement was. I saw them again at Worlds a few years later,
            themselves just as obsessed as I was.
          </p>
          <p>
            I hope that never changes. I hope students just like me will start
            robotics, cautiously learn a few concepts, write a few lines of
            code, and find themselves 5 years later pulling all-nighters
            <Info>Note: Completely optional. Get your sleep.</Info> working on
            whatever project caught their attention that week, and showing new
            students how it works.
          </p>
          <p>
            This site is what I wish I had when I started, written for every
            programmer who sits down with nothing but a laptop and a robot they
            barely understand, and doesn't shy away from the journey ahead. This
            course is to the best of my ability everything you need to know
            until you're a competent, independent <FIRST /> programmer. Some of
            it will come easy, some of it will be difficult, but that struggle
            itself is what makes you a stronger programmer and problem solver.
          </p>
          <p>
            This course is designed such that a student can press the "Start
            Learning" button, and come out the other end with the knowledge they
            need. It is designed to work for the student on a team of 50 and the
            student on a team of 5.
          </p>
          <p>
            Become obsessed. Talk to your fellow students and your mentors.
            Learn things that are completely irrelevant. Build the project
            everyone on your team says makes no sense. Ignore all my advice and
            form your own opinions. One day you'll watch your robot hit its auto
            and hopefully, with time, you'll find the right people, just as
            obsessed as you are. If you don't, teach someone an if statement and
            watch it happen all over again.
          </p>
          <p>- Kennan</p>
        </section> */}

        <section class="space-y-4 border-t border-background-offset pt-8">
          <h2 class="text-xl font-semibold tracking-tight">Licensing</h2>
          <p class="text-foreground-muted">
            week0.dev is open source. The platform code is{" "}
            <span class="font-medium text-primary">MIT-0</span> - fork it, host
            it, embed it, sell it, no strings attached. Lesson content is{" "}
            <span class="font-medium text-primary">CC BY-NC-SA 4.0</span>, which
            keeps the curriculum free to share and adapt noncommercially with
            credit.
          </p>
          <ul class="space-y-3 text-foreground-muted">
            <li>
              <span class="font-medium text-primary">No license needed:</span>{" "}
              using the site with students (camps, teams, classes), linking to
              any lesson, or running your own instance of the platform.
            </li>
            <li>
              <span class="font-medium text-primary">
                Free with credit (lesson content, noncommercial):
              </span>{" "}
              copying or adapting lessons for things like team training docs or
              class handouts. Credit us and share your version under the same
              license.
            </li>
            <li>
              <span class="font-medium text-primary">
                Commercial license needed (lesson content only):
              </span>{" "}
              using our lesson content in a paid product (book, paid course, and
              so on). The platform itself has no such restriction.
            </li>
          </ul>
          <p class="text-foreground-muted">
            Doing something we'd probably get behind, like a nonprofit program,
            a community event, or <FIRST /> outreach? Reach out to{" "}
            <a
              href="mailto:licensing@kennan.dev"
              class="underline underline-offset-4 hover:text-primary"
            >
              licensing@kennan.dev
            </a>{" "}
            and we'll work something out, most likely for free.
          </p>
          <p class="text-sm text-foreground-subtle">
            Summaries above; the files below are what actually count. Content is{" "}
            <span class="font-medium">CC BY-NC-SA 4.0</span>; starter code and
            the platform are <span class="font-medium">MIT-0</span>. You own the
            code you write on the site.
          </p>

          <div class="space-y-4 pt-4">
            {licenseFiles.map((file) => (
              <details class="rounded-md border border-background-offset">
                <summary class="cursor-pointer px-4 py-2 text-sm font-medium">
                  {file.title}
                </summary>
                <pre class="max-h-[40lh] overflow-auto border-t border-background-offset px-4 py-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                  {file.body}
                </pre>
              </details>
            ))}
          </div>
        </section>

        <FirstCopyright class="text-xs text-foreground-subtle pt-2" />
      </main>
      <Footer />
    </>
  );
}
