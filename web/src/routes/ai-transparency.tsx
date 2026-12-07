import { createFileRoute } from "@tanstack/solid-router";
import { FIRST } from "@week0/ui";
import { Footer } from "~/components/Footer/Footer";
import { Note } from "@week0/ui";
import { TopBar } from "~/components/TopBar/TopBar";
import { TransparencyLogEntry } from "@week0/ui";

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
            <Note>
              TLDR: Content is human-written. AI is used for scoped and
              verifiable development tasks.
            </Note>
            <p class="text-foreground-muted">
              I find myself quite conflicted on AI use. First, a few goals of
              this course.
            </p>
            <ol class="list-decimal pl-6 text-foreground-muted">
              <li>Provide quality content.</li>
              <li>
                Provide a gradual onboarding to real controls and robotics
                concepts.
              </li>
              <li>
                Be immediately useful to students in <FIRST />.
              </li>
              <li>
                Use my experience as a <FIRST /> alum to understand what
                concepts are actually needed and when.
              </li>
            </ol>

            <p class="text-foreground-muted">
              I think that using AI directly for lesson content would conflict
              with these. We are past the point that we can pretend AI models
              are not infuriatingly effective at what they do, but when I see
              students directly prompting LLMs, I worry that they are not
              gaining the fundamentals that'll make their experience as
              programmers worthwhile. I consider myself quite lucky to have
              gotten to experience <FIRST /> before AI coding agents evolved to
              the point they are at.
            </p>

            <p class="text-foreground-muted">
              The best example of my process is probably the runtime which runs
              Java in the browser. On paper I knew exactly how it should work,
              but in practice the first library was way too slow, the next was
              too heavy, and the JDK itself was huge and required some
              optimizations. With AI I could try all three end to end in a day
              instead of burning a week on each. Honestly, spending that much
              time on approaches I was going to throw out would’ve just been
              time not spent on lessons. The approach that stuck, I’ve gone
              through myself and understand well, because if it breaks, students
              can’t do anything. A lot of the smaller stuff in this project
              works the same way.
            </p>

            <p class="text-foreground-muted">
              As an industry as a whole, one of my biggest fears is that
              students and junior devs who are building for the first time with
              expert-level programmers in their terminal will miss out on the
              hard lessons: the days tracing weird edge cases or the error in
              prod you spend a frantic hour fixing. Doing these myself I think
              built my debugging and analysis skills much better than if I had
              AI at the time.
            </p>

            <p class="text-foreground-muted">
              When you learn to identify AI generated text, a fatigue sets in.
              To some extent it feels like if someone didn't even put in effort
              writing it, why should you put in effort reading it? One time, I
              was sent a 10,000-word document. Useful information, but entirely
              AI generated, with no care for applicability or quality. I
              begrudgingly read it for maybe 2 minutes before passing it into my
              own AI and asking it to pull out the actual important parts. That
              sucked. I think as a community, we need to figure out exactly how
              AI interfaces with the technical content we deliver, and I think
              the rules below are a good middle ground between ensuring quality
              and voice, but not hindering development speed.
            </p>

            <p class="text-foreground-muted">
              So for now, here are the real rules. All lesson content is written
              by a real human. An AI might make critiques on conciseness and
              structure. Where I dip into anything complicated, I'll provide
              links to available high-quality public resources, and do the due
              diligence on my side to make sure of accuracy.
            </p>
            <p class="text-foreground-muted">
              I do use AI for many programming tasks. The rules there are that
              it has to be either meticulously reviewed by me, or scoped in such
              a way that quality is confirmed either with tests or is low-stakes
              enough that small imperfections don't matter (like a placeholder
              page).
            </p>
            <p class="text-foreground-muted">
              If the rambling wasn't a clue, I'm still working this out. If you
              have thoughts, I'd love to hear them.
            </p>
            <a
              href="mailto:contact@kennan.dev"
              class="text-foreground-muted underline"
            >
              contact@kennan.dev
            </a>
          </section>

          <section class="space-y-4 border-t border-background-offset pt-8">
            <h2 class="text-xl font-semibold tracking-tight">
              Catalog of AI use (generated automatically)
            </h2>
            <p class="text-foreground-muted">
              Unfortunately generating a log of manual programming is a lot
              harder. Every step here contains a lot of manual verification and
              fixing.
            </p>

            <ul class="space-y-5">
              <TransparencyLogEntry
                date="2026-12-07"
                title="74181 ALU is a proper workspace package with a Simple/Advanced split."
              >
                The dropped-in <code>ti74181-solid-js</code> nested monorepo was
                flattened into <code>@week0/alu-74181</code>. The component now
                renders inside a <code>@week0/workbench</code> shell: schematic
                on one side, a tab stack on the other with a new{" "}
                <strong>Simple</strong> tab (quick NOT/AND/OR primer and a{" "}
                preset <em>1 + 2 = three</em> readout) alongside the{" "}
                <strong>Advanced</strong> tab that keeps the existing number /
                bit-checkbox controls. A <code>ResizeObserver</code> flips the
                workbench split to vertical below ~720&nbsp;px so the piece
                reads sensibly on phones, and the top-right-most NOT gate in
                the schematic is drawn dashed-red as a pedagogical "ignore the
                scary complexity, even this one's broken" marker.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-07"
                title="Courses have a dedicated detail page; landing uses a card grid."
              >
                The home page used to expand each unit inline to show its
                chapters and lessons, stored a per-user collapse state in D1,
                and had no standalone course URL. Each unit now has a{" "}
                <code>/units/&lt;slug&gt;</code> page with a header
                (course number, title, progress, duration), an optional
                author-controlled MDX preview beside the chapters, and the
                full chapter-sectioned lesson list. The landing page is now a
                two-column grid of <code>CourseCard</code> components that
                link into those pages. The collapse-state table and server
                functions were dropped. <code>CourseProgress</code> and{" "}
                <code>LessonRow</code> were extracted into their own
                components so the card and the course page share one
                rendering of them.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-07"
                title="Reading lessons now render the site footer at the end of the article."
              >
                The reading-lesson route previously ended at the{" "}
                <code>LessonNav</code> arrows — users scrolling past the bottom
                hit a dead space before the next-lesson link. The shared site{" "}
                <code>&lt;Footer /&gt;</code> (contact, license, legal links)
                now renders inside the reading main scroll region, matching the
                other prose pages (FAQ, About, Discord).
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-07"
                title="Lesson footer Prev/Next buttons now surface the target lesson's importance."
              >
                The Previous and Next cards in the lesson footer now include an{" "}
                <em>Essential</em> / <em>Useful</em> / <em>Niche</em> badge next
                to the title, using the same pill the course index shows. The
                badge was factored out of <code>CourseRow</code> into a headless{" "}
                <code>ImportanceBadge</code> in <code>@week0/ui</code> so both
                surfaces stay in sync.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-07"
                title="YouTube embeds now render as plain links in the markdown projection."
              >
                The lesson "copy as markdown" / <code>.md</code> export routes
                SSR each MDX body under{" "}
                <code>MarkdownRenderContext.Provider value={true}</code> and
                then run the HTML through <code>htmlToMarkdown</code>, which
                drops iframes — so the <code>&lt;YouTube&gt;</code> component
                was silently vanishing from exported prose. It now checks{" "}
                <code>useIsMarkdownRender()</code> and emits a plain{" "}
                <code>&lt;a&gt;</code> to a <code>youtu.be/&lt;id&gt;</code>
                short URL (with <code>?t=</code> when a <code>start</code> is
                set) wrapping the video title, so the markdown pass carries it
                through as <code>[title](url)</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Right-click a lesson to mark it completed or not started."
              >
                Both the home-page course rows and the breadcrumb's Lesson
                column now open a custom context menu on right-click of a lesson
                row: Open, Open in new tab, Copy link, then{" "}
                <em>Mark as completed</em> and <em>Mark as not started</em>.
                Completion toggles call <code>markLessonFinished</code> or a new{" "}
                <code>markLessonNotStarted</code> server fn that soft- disables
                both the started and finished rows for that lesson, then fires{" "}
                <code>router.invalidate()</code> so the progress icons across
                the app repaint. The home-page status legend grew a small info
                chip pointing readers at the new right-click.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Session-field mutations are optimistic; router.invalidate removed from the hot paths."
              >
                Every toggle that writes a <code>SessionSummary</code> field —
                TopBar sun/moon, Settings mode/theme-picker/tab-size/
                markdown-copy/hide-topbar-in-fullscreen/system-prompt/code-
                system-prompt, paintbrush theme picker, one-time fullscreen
                hide-topbar prompt — used to <code>await</code> the mutation
                server fn then <code>router.invalidate()</code> before any UI
                reacted. That chained three sequential D1 round-trips per click
                (better-auth session read, config upsert, root{" "}
                <code>beforeLoad</code> re-running <code>summarizeSession</code>{" "}
                with its LEFT JOIN against <code>account</code>).{" "}
                <code>UserDataProvider</code> now carries a{" "}
                <code>Partial&lt;SessionSummary&gt;</code> optimistic override;{" "}
                <code>setOptimisticSession(patch)</code> merges a patch into it
                and all derived accessors (<code>themeKind</code>,
                <code>effectiveTheme</code>, <code>tabSize</code>,
                <code>showMarkdownCopy</code>,{" "}
                <code>hideTopbarInFullscreen</code>, favorites) read from the
                merged view. Each click now flips the context synchronously and
                fires the server call without <code>await</code>; override
                entries auto-clear once the base session catches up.{" "}
                <code>TermsGate</code>'s <code>router.invalidate()</code> was
                redundant before a <code>window.location.reload()</code> —
                deleted. Call sites that still invalidate on purpose: sign-out
                (needs full session wipe), lesson started/finished (breadcrumb
                badges across the app), the clear-progress button, placement
                refresh, and the create-theme route.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Workbench Layout tab replaces the Reset-layout toolbar button."
              >
                The code/wire/sim toolbars used to carry a single "Reset layout"
                button. It's been replaced with a "Layout" button that opens a
                built-in Layout tab inside the workbench itself. The tab renders
                the current layout as a tree (splits, stacks, tabs) with
                drag-and-drop to reorder siblings or reparent subtrees, plus the
                Reset button moved inside. The tree reuses{" "}
                <code>@thisbeyond/solid-dnd</code>'s already-mounted
                DragDropProvider and a new set of immutable tree helpers (
                <code>moveNode</code>, <code>moveTabToStack</code>,{" "}
                <code>isDescendant</code>) in <code>packages/workbench</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Kebab-case ids on every lesson heading."
              >
                The MDX build pipeline now runs a small rehype stage that walks
                the hast tree and assigns an <code>id</code> attribute to every{" "}
                <code>h1</code>–<code>h6</code>. The slug comes from the
                heading's text content, lowercased, with runs of
                non-alphanumeric characters collapsed to a single <code>-</code>
                ; repeated slugs within one lesson get a <code>-2</code>,{" "}
                <code>-3</code>, … suffix so anchors stay unique. Lets lesson
                prose be deep-linked and gives a future table of contents
                something to point at.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Tutor prompts carry a chapter index instead of the full course."
              >
                The inlined lesson index attached to tutor-chat and code-help
                prompts now scopes to the current chapter rather than every
                lesson in every unit. The full course index is still linked via
                the <code>llms.txt</code> URL for models that can fetch, so a
                model that needs the wider picture can pull it on demand.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Playground landing + continue-learning modal polish."
              >
                The playground picker tiles now fill the viewport in an
                equal-sized grid (responsive sizing shrinks icons on phones) and
                pull in a new <code>JavaLogo</code> and <code>WpiLibLogo</code>{" "}
                brand-icon component (WPI mark sourced from
                wpilibsuite/branding). The home page's "Where would you like to
                start?" modal now sizes larger with more breathing room and
                renders each option's lesson as a <code>LessonLink</code>{" "}
                breadcrumb instead of inlining the title into the prompt.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Course progress numbers get a hover breakdown."
              >
                The "X / Y" count next to each course's progress bar on the home
                page now shows a Tippy popover on hover, breaking the single
                ratio out into lessons placed out (hidden when zero), completed,
                in-progress, and not started. Uses the existing{" "}
                <code>HoverCard</code> primitive, so no new dependency.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Collapsed-course state moved from localStorage to a per-user table."
              >
                The home page's course rows persist which units the reader has
                collapsed. That state used to live in <code>localStorage</code>,
                so SSR always painted every unit expanded and the client snapped
                them closed on hydration. The set now lives in a new{" "}
                <code>collapsed_course</code> table keyed on{" "}
                <code>(user_id, course_slug)</code>; the home loader reads it
                alongside lesson progress and seeds a Solid context that{" "}
                <code>CourseRow</code> consumes. Toggles are optimistic — the
                signal flips immediately and a server function writes the row
                (insert on collapse, delete on expand) in the background. The
                old module-level signal and localStorage read/write are gone.
                Author asked for the move; agent authored the schema, data
                layer, server fns, context, and loader wiring.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Why Java: language difficulty 1D scale."
              >
                Added a new <code>LanguageDifficultyLine</code> component
                rendered at the top of the Difficulty section in the "Why Java?"
                lesson. It's a horizontal SVG scale from "Harder" (left) to
                "Easier" (right) with inline logos for C++, Java, Python,
                LabVIEW, and Blockly positioned along the line — C++ at the far
                left, Blockly at the far right, LabVIEW between Python and
                Blockly. C++, Java, and Python logos come from npm{" "}
                <code>programming-languages-logos</code>, the LabVIEW glyph from
                simpleicons, and Blockly from its docs site logo; all four are
                inlined as SVG so nothing is fetched at runtime. Author picked
                positions and ordering; agent authored the component and wired
                the import.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="LessonNav: skip-to-unread row stacks under skip-to-next-essential."
              >
                <code>LessonNav</code> already rendered a "Skip to next
                essential" row when the immediate next lesson was non-essential.
                Added a second parallel row, "Skip to unread", which fires when
                the immediate next lesson is already finished (<code>done</code>{" "}
                or <code>placement-passed</code>) and there's a later lesson
                that isn't. Both rows are independent and can stack when the
                next lesson is both non-essential and read.{" "}
                <code>LessonNavLink</code> grew a{" "}
                <code>completed: boolean</code> field so the nav can gate the
                new affordance; the lesson route computes it from the decorated
                content index (<code>applyStatuses</code>) and threads a new{" "}
                <code>skipUnread</code> prop through every variant (
                <code>Reading</code>, <code>Quiz</code>,{" "}
                <code>CodeLessonView</code> code/simulate,{" "}
                <code>WireLessonView</code>). Storybook coverage picks up two
                new stories, <code>WithSkipToUnread</code> and{" "}
                <code>BothSkips</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Home Start Learning: branch between direct-start and a Review / Fill in gaps / Continue modal."
              >
                The landing page's primary CTA used to be a plain anchor to
                "first non-done lesson" with a fallback to the first lesson. It
                now short-circuits to a direct link when the very first lesson
                is still incomplete, and otherwise opens a modal (
                <code>showModal</code>) laid out as three columns:{" "}
                <strong>Review</strong> (start from the beginning),{" "}
                <strong>Fill in gaps</strong> (first incomplete lesson, plus
                first incomplete <em>essential</em> lesson when that's a
                different target), and <strong>Continue</strong> (most recently
                started lesson if still in-progress, plus the lesson immediately
                after the most recent in the lesson tree). "Completed" is now{" "}
                <code>done</code> or <code>placement-passed</code> — the old
                predicate only treated <code>done</code> as complete, which was
                inconsistent with the status legend. The modal body is a
                headless <code>StartLearningModal</code> in{" "}
                <code>@week0/ui</code> (title + columns of options; label/href
                only, no router or context reads), with Storybook coverage for
                populated / deduped-essential / everything-complete states. Copy
                lives in Paraglide (<code>home_start_*</code>) with English +
                pirate translations.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Code lessons: auto-complete on scroll-to-end, markdown-only lessons bypass the hasRun gate."
              >
                The code-lesson completion gate was unreachable for two kinds of
                lessons. Reading lessons already had an{" "}
                <code>ImplicitCompletionSentinel</code> at the bottom of the
                article — I promoted it to a shared component (
                <code>packages/editor/src/Shared/CompletionSentinel</code>) and
                mounted it inside <code>LessonArticlePane</code>, so{" "}
                <em>any</em> code or simulate lesson's article now satisfies the{" "}
                <code>scrolledEnd</code> side of the gate when the user reaches
                the end — authors no longer have to drop{" "}
                <code>&lt;MarkCompletion&gt;</code> explicitly (and when they
                do, the duplicate call is a no-op). The other half of the gate
                is <code>hasRun</code>, which listens for a{" "}
                <code>&#123; type: "run" &#125;</code> event that{" "}
                <code>CodeRunner</code> only emits when the active file is Java
                (the Run button is{" "}
                <code>Show when=&#123;mode() === "java"&#125;</code>).
                Markdown-only starters therefore could never satisfy the gate;
                the lesson route now seeds <code>hasRun</code> to{" "}
                <code>true</code> when{" "}
                <code>resolved.language === "markdown"</code>, so those lessons
                complete on scroll alone. Concrete symptom this fixes:{" "}
                <em>Introduction to the editor + markdown</em> (editor-tour)
                never got the done check.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Wire replay: Recording as its own workbench panel, play/pause fixes, X-to-close."
              >
                Promoted the wire replay surface from "swap the live canvas into
                readonly mode" to a proper workbench panel. The{" "}
                <code>Wire</code> variant now registers a <code>recording</code>{" "}
                panel (rendered by the replay engine, separate from the live
                wire tab) that's added via <code>splitStackWithTab</code> the
                first time the student hits play — vertical-splitting off
                whichever stack currently hosts the wire canvas. An <em>X</em>{" "}
                button to the left of the play control closes the panel and
                pauses playback; the next play click re-opens it. The X has a
                Tippy tooltip explaining that stacking it behind another tab is
                the lighter "hide" path. Export (downloads{" "}
                <code>hardware.json</code>) and Reset layout now live in the
                Wire toolbar at all times, matching <code>CodeRunner</code>.
                Along the way, a real bug: my prior iteration constructed the
                audio clock inside a <code>createEffect</code>, so a{" "}
                <code>props.recording</code>
                identity change — which happens on every EditStage render
                because the object literal is rebuilt — tore down the audio
                event listeners via Solid's effect-scope cleanup. Play/pause
                silently stopped working.{" "}
                <code>runWithOwner(componentOwner, …)</code> reparents the
                setup's cleanups to the component owner so they only fire on
                unmount. The workbench package now exports{" "}
                <code>removeTab</code> / <code>normalizeLayout</code> so layout
                mutations outside the tree module stay consistent. High-level
                replay state (engine init, playing transitions, auto-pause, end,
                panel open/close) is logged under the <code>[Wire-replay]</code>{" "}
                tag.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Snippet bundles: mainClassBundle, variablesAndMath, descriptions."
              >
                Split <code>content/snippets/java.ts</code> into a{" "}
                <code>java/</code> folder with one file per topic (
                <code>main-class</code>, <code>variables-math</code>,{" "}
                <code>printf</code>) and an <code>index.ts</code> that exposes
                only bundles — <code>mainClassBundle</code>,{" "}
                <code>variablesAndMath</code>, and{" "}
                <code>PrintfSnippetBundle</code>. Added a{" "}
                <code>description</code> field to <code>SnippetDef</code> and
                rendered it on <code>SnippetCard</code> between the header and
                the code; search also scores against it. Filled out the{" "}
                <code>mainClass</code> snippet with a real{" "}
                <code>public static void main</code> skeleton and added a{" "}
                <code>println</code> snippet. Cascaded the bundles through every
                code lesson in unit 02 by the point each concept is first
                taught: <code>mainClassBundle</code> from the syntax lesson
                onward, <code>variablesAndMath</code> from the variables lesson
                onward, <code>PrintfSnippetBundle</code> from the new printf
                lesson onward.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Playground landing redesign + completed-projects as openable content."
              >
                The playground picker is now a four-tile grid: "Start a Java
                project" (drills into the existing starter picker), "Start a
                WPILib project" (disabled, coming-soon badge), "Open existing
                project" (your lesson and playground work in one list), and
                "Reference completed projects" (opens a clone of an example into
                your workspace). Added a new <code>CompletedProjectDef</code>{" "}
                content type, a{" "}
                <code>content/completed-projects/*/project.ts</code> authoring
                pattern mirroring starters, and extended{" "}
                <code>ContentIndex</code> with a <code>completedProjects</code>{" "}
                map so <code>@week0/metadata</code>-driven consumers can
                enumerate them. Icons use the project's <code>solid-icons</code>{" "}
                fork. No lesson prose was touched.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Snippets panel: fuzzy search + PrintfSnippetBundle wired through the course."
              >
                The lesson snippets pane now has a search box above the list
                with subsequence-based fuzzy matching across title, language,
                and body text (consecutive-run and word-boundary bonuses, title
                weighted heaviest). Added a batch of basic Java snippets to{" "}
                <code>content/snippets/java.ts</code> — integer and double/float
                variables, arithmetic, casting between them, and{" "}
                <code>printf</code> / <code>String.format</code> padding
                (right-align, left-align, zero-pad, fixed decimal places). The
                printf six are grouped as <code>PrintfSnippetBundle</code>.
                Added a new "Using printf to print numbers" code lesson right
                before the drivetrain speed calculator table, and attached{" "}
                <code>PrintfSnippetBundle</code> to every code lesson from that
                point onward (31 lessons across units 07–17). Lesson bodies were
                not touched — only the existing <code>meta.en.ts</code> files
                gained a <code>snippets:</code> wiring prop.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Wire-lesson replay: capture and play back circuit edits + camera."
              >
                Extended the replay pipeline so wire lessons play back
                end-to-end. Two new event types in <code>@week0/events</code>:{" "}
                <code>wire:set-circuit</code> carries a full serialized circuit
                (snapshot-only, no delta ops — the student side never re-runs
                auto-routing or auto-placement) and <code>wire:set-view</code>{" "}
                carries an <code>{"{ x, y, w, h }"}</code> world-space viewBox
                that SVG letterboxes into any viewport, so the author's view
                fits on any form factor. Schema version bumped to 2.{" "}
                <code>ReplayEngine</code> gained an optional{" "}
                <code>wireSink</code> that it binary-searches on every seek
                (pure state lookup, O(log n)), identity-compared so a 60Hz clock
                tick doesn't spam the sink. <code>HardwareCanvas</code> gained{" "}
                <code>externalCircuit</code> / <code>externalCamera</code>{" "}
                controlled props (reconciled via Solid store) plus a{" "}
                <code>readonly</code> gate that strips editor chrome and
                disables pointer events. The <code>Wire</code> variant accepts a{" "}
                <code>recording</code> prop that wires an audio clock through
                the engine and feeds the sink's output into the canvas's
                controlled props. Admin recorder emits the events on every
                circuit edit (via the existing <code>onChange</code> boundary
                that skips auto-router output) and on every user-initiated
                pan/zoom, debounced at 200ms so smooth pans don't flood the
                stream. Student-side <code>WireLessonView</code> fetches the
                recording's bundle and threads it into Wire, matching how code
                and reading lessons do it. New vitest suite covers forward seek,
                backward seek, identity dedup, and the pre-first-event fallback.
                Long-form rationale at{" "}
                <code>docs/agent-output/wire-replay-events-plan.md</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Admin record page: Wire-lesson mode added."
              >
                <code>/dev/record</code> now has a third mode button next to
                Code / Reading: <em>Wire</em>. Picking a wire lesson mounts the{" "}
                <code>Wire</code> variant inside a worker-less{" "}
                <code>CodeRunnerProvider</code> so the author narrates while the
                hardware canvas is on-screen. The capture surface uses the same
                audio + article-click-highlight shape as reading-mode capture —
                circuit edits are intentionally <em>not</em> captured as replay
                events in v1 (would need new wire-shaped event types); the
                canvas just shows the starter's seeded state. Starter resolution
                reuses the metadata-driven path: <code>lesson.starter</code> if
                declared, otherwise a synthetic blank-<code>hardware.json</code>{" "}
                seed so wire lessons that share a project via{" "}
                <code>project:</code> still get a sensible seed. Published
                metadata gains a <code>kind: "wire"</code> branch alongside{" "}
                <code>code</code> / <code>reading</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Terms of Service + Privacy Policy acceptance gate on first GitHub sign-in."
              >
                New users signing in with GitHub now see a blocking modal before
                they can use the site: "I accept the Terms of Service and
                Privacy Policy" with Accept and Cancel buttons. Backdrop and{" "}
                <kbd>Esc</kbd> dismissal are disabled so the modal only exits
                through one of those two actions. Clicking{" "}
                <em>Cancel and delete account</em> calls a new{" "}
                <code>declineTermsOfService</code> server function that first
                re-reads <code>user_config</code> to guard against a racing
                acceptance (two tabs), then <code>removeUser(user.id)</code>s
                the row (cascades through every FK) and lets{" "}
                <code>requireUser</code> create a fresh anonymous session on the
                next request. Implementation: new nullable{" "}
                <code>user_config.terms_accepted_at</code> column (migration{" "}
                <code>0022</code>) plumbed through <code>SessionSummary</code>;
                a <code>&lt;TermsGate /&gt;</code> component at{" "}
                <code>web/src/components/TermsGate/</code> mounted in{" "}
                <code>__root.tsx</code> opens the modal via{" "}
                <code>showModal</code> when the session is non-anonymous and the
                column is NULL. Existing GitHub-linked users were pre-accepted
                via migration <code>0023</code> so the modal only surfaces for
                genuinely new sign-ups going forward.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="GitHub OAuth: stopped storing real email addresses."
              >
                Updated the better-auth GitHub provider at{" "}
                <code>packages/db/src/auth.ts</code> to omit the default{" "}
                <code>user:email</code> scope (only <code>read:user</code> is
                requested now) and added a <code>mapProfileToUser</code> that
                replaces whatever email GitHub returns with a synthetic{" "}
                <code>github-&lt;id&gt;@noreply.learnrobotics.dev</code>{" "}
                placeholder before better-auth persists the row. Added a data
                migration at{" "}
                <code>web/drizzle/0021_wipe_github_emails.sql</code> that
                rewrites existing stored emails to the same synthetic form so
                older rows don't retain real addresses. Better Auth requires a
                unique non-null email at the schema level — a constraint I'm not
                touching for this change — hence the synthetic value instead of{" "}
                <code>NULL</code>. The admin users list will now show the
                synthetic address for GitHub-linked accounts; names and the
                GitHub numeric id on the account row still identify a user.
                Author also updated the Privacy Policy to drop references to
                GitHub email collection; I transcribed the new text into{" "}
                <code>content/privacy_policy/body.en.mdx</code> at author
                direction.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Settings: Export everything — single-zip download of all user data, built server-side."
              >
                Added an <em>Export everything</em> section to{" "}
                <code>/settings</code>, the counterpart to the delete-account
                flow. The button is a plain{" "}
                <code>&lt;a href="/api/export" download&gt;</code> that hits a
                new route handler at <code>web/src/routes/api/export.ts</code>;
                the handler authenticates via the existing session cookie and
                composes a <code>.zip</code> in-memory with{" "}
                <code>fflate.zipSync</code>. Contents: one directory per project
                (source files unpacked at their stored paths, plus a{" "}
                <code>_meta.json</code>) and JSON dumps of settings, lesson
                progress, quiz results, custom themes, placement history, and a
                trimmed account snapshot. OAuth access/refresh tokens, Better
                Auth session rows, and admin-only recordings are deliberately
                omitted — the archive is user-facing data, not credentials. New
                data helpers <code>listProjectsWithFiles</code>,{" "}
                <code>listAllQuizResults</code>, and <code>readOwnExport</code>{" "}
                live in <code>packages/db/src/data/</code>. The Delete-account
                modal's prose now points at this real button and fixes
                "irreversable" → "irreversible."
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Terms of Service page added, drafted with AI assistance."
              >
                Added <code>/terms-of-service</code> (source at{" "}
                <code>content/terms_of_service/body.en.mdx</code>,
                plain-markdown mirror at <code>/terms-of-service.md</code>),
                following the same pattern as the Privacy Policy page. Covers
                acceptance, age/GitHub, the "you own your code, limited license
                to me for storage" grant, content-licensing pointers back to{" "}
                <code>/about</code>, acceptable-use rules,
                suspension/termination, no-warranty and limitation-of-liability
                boilerplate, indemnification, third-party services, FIRST
                trademark disclaimer, governing law, and change notification.
                Author dictated the ownership/license framing; AI drafted the
                legal-boilerplate sections around it. Footer updated to link
                both the Terms of Service and the Privacy Policy.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Settings: Delete account, with a confirmation modal and hard cascading delete."
              >
                Added a <em>Delete account</em> section to{" "}
                <code>/settings</code>. Clicking <em>Delete account</em> opens a
                modal confirming the action and pointing users at the
                playground's <em>Export</em> button if they want to keep their
                code; confirming calls a new <code>deleteOwnAccount</code>{" "}
                server function that invokes{" "}
                <code>removeUser(session.user.id)</code>. The delete is a hard
                cascade — every foreign key on <code>user.id</code> is{" "}
                <code>onDelete: "cascade"</code>, so sessions, OAuth accounts,
                user config, projects, quiz results, lesson started/finished
                markers, custom themes, and placement rows all go with it. The
                client then signs out and bounces to the home page.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Privacy Policy page added, drafted with AI assistance."
              >
                Drafted <code>/privacy-policy</code> (source at{" "}
                <code>content/privacy_policy/body.en.mdx</code>, plain-markdown
                mirror at <code>/privacy-policy.md</code>) to formalize what the
                FAQ already said about anonymous accounts, GitHub sign-in, and
                COPPA, and to add the surrounding sections a privacy policy
                legally needs — cookies, third parties (Cloudflare hosting and
                its server-side analytics; GitHub for sign-in), retention,
                export/delete rights, GDPR/CCPA rights, data transfers,
                security, and change notification. The <em>what we collect</em>{" "}
                wording was dictated by the author; the structural scaffolding
                and the legal-category boilerplate were drafted by AI and
                reviewed. Footer updated to link the page.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-06"
                title="Admin record page: metadata-driven starter, broader lesson picker, replay auto-focus fix."
              >
                <code>/dev/record</code> dropped the manual Starter dropdown —
                every code-style lesson now resolves its starter the same way
                the real lesson route does (<code>lesson.starter</code>, else
                the <code>Main.java</code> default seed). The lesson picker
                lists all non-quiz lessons grouped by{" "}
                <code>unit · chapter</code> via <code>&lt;optgroup&gt;</code>,
                and <code>#&lt;lessonId&gt;</code> in the URL preselects on
                mount + stays in sync via <code>replaceState</code>. The
                published stage shows an <em>Uploaded to R2</em> confirmation
                with a ready-to-paste <code>recording: "&lt;id&gt;",</code>{" "}
                snippet for the lesson's <code>meta.&lt;locale&gt;.ts</code>{" "}
                alongside a copy button for the bare id. Along the way, fixed a
                bug where the Replay tab in record → edit could appear blank
                because a persisted layout had the tab but a different one
                active — the shell now refocuses Replay when the caller passes{" "}
                <code>autoFocusRecording</code>, not just on first insert.
                Separately, added the missing{" "}
                <code>runtime.conditional-host-import-0.wasm</code>{" "}
                <code>?url</code> import to{" "}
                <code>web/src/lib/providers.ts</code> so the ristretto runtime
                loads cleanly after jco started emitting a fourth core module.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Top bar profile menu now uses the shared HoverCard (Tippy.js) primitive."
              >
                The <code>ProfileMenu</code> dropdown was a hand-rolled{" "}
                <code>absolute top-full</code> panel with its own document-click
                and <kbd>Esc</kbd> listeners. It now reuses the same{" "}
                <code>HoverCard</code> primitive the other top-bar affordances
                use — portaled to <code>document.body</code>, flip/shift
                constrained, outside-click dismissal handled by tippy. To
                support a menu (vs. a tooltip), <code>HoverCard</code> gained a{" "}
                <code>trigger: "hover" | "click"</code> prop and the{" "}
                <code>content</code> render-prop now receives a{" "}
                <code>close</code> callback so menu items can dismiss the
                popover.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Admin record page: hash-shareable URLs, chapter-grouped lesson picker, copy-paste snippet on publish."
              >
                <code>/dev/record</code> now reads{" "}
                <code>#&lt;lessonId&gt;</code> from the URL on mount and
                preselects that lesson — flipping mode to match its kind and,
                for code-style lessons, pinning the starter if one is declared.
                Selection changes <code>replaceState</code> the hash so the URL
                in the bar is always a shareable link. The lesson dropdowns also
                stopped skipping anything non-quiz: all <code>reading</code>,{" "}
                <code>code</code>, <code>sim</code>, <code>wire</code>, and{" "}
                <code>simulate</code> lessons appear, grouped by{" "}
                <code>unit · chapter</code> via <code>&lt;optgroup&gt;</code>,
                and code-mode lessons without an authored <code>starter:</code>{" "}
                are still listed (the author picks a starter manually). The
                published stage now shows an <em>Uploaded to R2</em>{" "}
                confirmation with a ready-to-paste{" "}
                <code>recording: "&lt;id&gt;",</code> snippet for the lesson's{" "}
                <code>meta.&lt;locale&gt;.ts</code> alongside a copy button for
                the bare id.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="LessonNav: skip-to-next-essential affordance."
              >
                The lesson-footer <code>LessonNav</code> now exposes a third
                link below the prev/next row: <em>Skip to next essential</em>.
                <code>LessonNavLink</code> gained an{" "}
                <code>essential: boolean</code> flag; the lesson route computes
                the direct neighbors' flag from each lesson's authored{" "}
                <code>importance</code> and walks forward via a new{" "}
                <code>findNextMatchingLesson</code> helper in{" "}
                <code>@week0/metadata/tree</code> to find the next lesson marked{" "}
                <code>importance: "essential"</code>. The skip link only renders
                when the direct <code>next</code> exists and is itself
                non-essential — otherwise there's nothing to skip past. Threaded
                through the <code>ReadingLesson</code>, <code>QuizLesson</code>,
                and the inline <code>LessonNav</code> usages inside the code /
                wire / simulate articles.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Hardware: no duplicate wires; Wire tab-header dropdown escapes the overflow-hidden tab strip."
              >
                Two small fixes on the hardware canvas. First, clicking a second
                wire between the same two pins is now rejected —{" "}
                <code>handlePinClick</code> calls a new{" "}
                <code>cableBetween(circuit, a, b)</code> helper exported from{" "}
                <code>@week0/hardware</code> and clears the draft instead of
                creating a redundant cable. Second, the Wire tab's three-dot{" "}
                <code>ActionsMenu</code> was rendering its dropdown via{" "}
                <code>position: absolute</code> inside the workbench tab strip,
                which has <code>overflow-hidden</code> (TabStack{" "}
                <code>section</code>) and <code>overflow-x-auto</code> (tab bar)
                — the menu was opening below the strip and getting clipped.
                Switched <code>ActionsMenu</code> to a <code>Portal</code> with{" "}
                <code>position: fixed</code> anchored to the trigger's bounding
                rect, reflowing on scroll/resize, so the menu escapes any
                ancestor clipping.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Gruvbox Dark + Gruvbox Dark Hard themes added to the picker; experimental-theme disclaimer in the picker modal."
              >
                Added <code>packages/themes/themes/gruvbox-dark.json</code> and{" "}
                <code>gruvbox-dark-hard.json</code>, community-source themes
                based on Pavel Pertsev's Gruvbox retro-groove palette (medium
                and hard contrast dark variants). Palette roles were mapped from
                the original VS Code color definitions —{" "}
                <code>app.background</code> from <code>bg0</code>,{" "}
                <code>app.backgroundOffset</code> from <code>bg1</code>, token
                colors from the base-token scope map; the hard variant swaps{" "}
                <code>bg0_medium</code> for <code>bg0_hard</code> on the editor
                and app background. Also added a short disclaimer under the
                "Themes" heading in <code>ThemePicker</code> noting that
                non-official themes are experimental.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Interactive stdin in the code-runner: System.in works, Input panel splits off Output on first read."
              >
                Added a sync <code>HostStdin</code> reader on the Rust side that
                calls two new WIT host imports (<code>stdin-requested</code> and{" "}
                <code>read-stdin</code>) in <code>crates/runtime</code>. The
                transpile step marks <code>read-stdin</code> as an async import
                so JSPI suspends the guest wasm until the host Promise resolves
                — the same mechanism <code>Thread.sleep</code> was already
                using, no changes to the ristretto submodule. The session
                exposes <code>pushStdin</code>, <code>closeStdin</code>, and{" "}
                <code>onStdinRequested</code>; the execution worker protocol
                gains <code>stdin</code> / <code>stdin-close</code> requests and
                a <code>stdin-requested</code> event, relayed through the
                outer-inner worker pair. On the UI side a new{" "}
                <code>StdinPane</code> surfaces as an Input tab split off the
                Output stack via <code>splitStackWithTab</code> the first time a
                running program reads stdin; before that it isn't in the layout
                at all. The code-runner store tracks per-run{" "}
                <code>stdinOpen</code> / <code>stdinTranscript</code>/{" "}
                <code>stdinEof</code> so a fresh Run clears state without
                touching the user's layout.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Course index: info-callout icon per chapter, OOP + file-handling miniprojects, Enums + Why-use-OOP lessons."
              >
                Added an optional <code>additionalInfo</code> field to{" "}
                <code>ChapterDef</code> and rendered it as a top-right info icon
                with a hover popover on each chapter card in{" "}
                <code>CourseRow</code>. Populated it on the User Input chapter
                to call out that the console-input material isn't the FIRST way
                to read inputs. Expanded the Object Oriented Programming chapter
                with a "Why use OOP?" opener and an "Enums" closer. Inserted two
                new chapters between advanced datatypes and the final project: a
                miniproject refactoring the draw-a-field game with classes,
                methods, and inheritance; and an "Interacting with files"
                miniproject for tracking robot issues (record, save, list).
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Tutor prompt overhaul, public lesson .md URLs, llms.txt v2.1, FAQ route, @week0/markdown package."
              >
                Extracted markdown handling into a new workspace package{" "}
                <code>@week0/markdown</code> (prompt-bundle builders,{" "}
                <code>MarkdownCopy</code>, MDX provider + components,{" "}
                <code>html-to-markdown</code>) so the editor package stays
                focused on the lesson surface and the plumbing has one home.
                Replaced the opinionated reading/code prompts with ones that
                reason instead of recite: a course index is inlined via a new{" "}
                <code>CourseContext</code>, the lesson block is wrapped in{" "}
                <code>&lt;lesson&gt;</code> XML attributes, the student's level
                is framed as a default (not a gate), and the "stay a tutor" rule
                is dropped so the model adapts when the user turns out to be a
                mentor or an experienced dev. Each lesson now has a public
                clean-markdown sibling URL at <code>/units/.../lesson.md</code>,
                surfaced via{" "}
                <code>&lt;link rel="alternate" type="text/markdown"&gt;</code>.{" "}
                <code>/api/llms</code> was replaced by a spec-compliant
                <code>/llms.txt</code> (Jeremy Howard v2.1), linked from the
                root via <code>&lt;link rel="describedby"&gt;</code>. Added a{" "}
                <code>conceptSummary</code> field to lesson meta that flows into
                the llms.txt entry when the author populates it. Added an FAQ
                route backed by MDX in <code>content/faq/</code> with a Copy
                Markdown button and a top-bar link. The <code>?for=copy</code>{" "}
                query toggle on the tutor-bundle endpoint was retired —{" "}
                <code>/api/content/md</code>
                always returns the full bundle now.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="CodeRunner: verbose Compile + Deps panels, auto-focus on phase transitions."
              >
                The code-runner worker was already emitting <code>timing</code>,{" "}
                <code>memory</code>, and <code>error.failure</code> events, but
                the store silently dropped them. Wired those through the store (
                <code>timings</code>, <code>memoryBytes</code>,{" "}
                <code>memoryPeakBytes</code>, <code>runFailure</code>,{" "}
                <code>pipelinePhase</code>) and expanded the Compile pane to
                show the current phase, per-run timings (
                <code>teavm-compile</code>, <code>vm-run</code>,{" "}
                <code>total</code>), wasm memory peak, and full run-failure
                details (classification, elapsed ms, trap name/message/stack).
                The Deps pane now surfaces the deps-stage breakdown —{" "}
                <code>jdk-fetch</code>, <code>teavm-wasm-load</code>,{" "}
                <code>teavm-sdk-load</code>, <code>teavm-instantiate</code>,{" "}
                <code>ristretto-cores-fetch</code>,{" "}
                <code>ristretto-instantiate</code> — beside its progress bar.
                Auto-focus was extended so phase=<code>compiling</code> flips
                the console to Compile and phase=<code>running</code> flips it
                to Output; the existing sticky behaviour (user clicks a tab →
                auto-promotion yields and badges-count instead) is preserved.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="TopBar: animate out of the way in fullscreen with a one-time opt-in prompt."
              >
                When the page enters fullscreen the top bar now slides
                off-screen and reappears when the pointer approaches the top of
                the viewport. Fullscreen detection goes through{" "}
                <code>matchMedia("(display-mode: fullscreen)")</code> so the
                same path covers both the TopBar's own fullscreen button and
                native F11. Peek stickiness is derived structurally from pointer
                Y against a zone sized as <code>2× headerEl.offsetHeight</code>,
                which keeps the bar revealed while the cursor moves down through
                an editor toolbar (Format / Run / …) immediately beneath it. The
                grid layout's auto row was swapped for{" "}
                <code>var(--topbar-h, auto)</code>, and the CSS variable
                collapses to <code>0px</code> only while the bar is actually
                slid out — so the editor row below resizes in step with the bar
                coming back. Added a new user-config column{" "}
                <code>hide_topbar_in_fullscreen</code> (NULL = never asked,{" "}
                <code>true</code> = hide, <code>false</code> = keep shown),
                plumbed through the session summary, a{" "}
                <code>setHideTopbarInFullscreen</code> server fn, and a toggle
                in <code>/settings</code>. The first time a user fullscreens
                without a stored preference, a one-time modal asks "Do you want
                to see the top bar in fullscreen?" with Hide / Show buttons;
                dismissing without choosing leaves the pref NULL so the next
                fullscreen entry re-prompts.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Wire variant: tab-header dropdown menu for canvas actions."
              >
                The hardware canvas's background right-click menu was the only
                entry point for canvas-wide actions (auto-wire, auto-arrange,
                delete all), and auto-arrange's configure pane was hidden behind
                a right-click on its toolbar button. Added a three-dot{" "}
                <code>ActionsMenu</code> dropdown to the Wire tab's header that
                renders the same action list, plus two new entries — "Configure
                auto-arrange…" (moved off the toolbar right-click) and "Copy
                hardware.json". Both surfaces source from one{" "}
                <code>buildWireMenuActions()</code> builder inside{" "}
                <code>HardwareCanvas</code>, exposed via a new{" "}
                <code>onWireMenuActionsChange</code> prop, so the dropdown and
                the background right-click never drift.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Extract @week0/metadata: shared lesson-tree primitives for bundle sizes, playground picker, and typed lesson links."
              >
                Three systems that each walked the{" "}
                <code>
                  content/units/&lt;NN-unit&gt;/&lt;NN-chapter&gt;/&lt;NN-lesson&gt;
                </code>{" "}
                tree on their own — the Vite bundle-size manifest plugin, the
                playground lesson dropdown, and the type-safe{" "}
                <code>&lt;LessonLink&gt;</code> codegen — had duplicated the{" "}
                <code>NN-slug</code> regex, the <code>LessonSizeManifest</code>{" "}
                shape, and the three-deep{" "}
                <code>for unit → for chapter → for lesson</code> walk across
                five call sites. Carved out a new workspace package{" "}
                <code>@week0/metadata</code> containing a generic{" "}
                <code>iterLessons</code> iterator, the shared{" "}
                <code>parseSegment</code>/<code>stripOrderPrefix</code> helpers,
                the manifest type shape, and the lesson-id codegen. The
                glob-based content index still lives in{" "}
                <code>@week0/content</code> (its <code>import.meta.glob</code>{" "}
                calls can't move), but now consumes <code>@week0/metadata</code>{" "}
                instead of re-rolling its own primitives. The Vite plugin,
                offline modal, playground picker, prefetcher, home route, and
                record page all switched to the shared iterator.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Top bar: fullscreen toggle and HoverCard tooltips on icon buttons."
              >
                Added a fullscreen button alongside the GitHub and Offline
                buttons in the top bar. Uses the Fullscreen API on{" "}
                <code>document.documentElement</code>, swaps between the
                enter/exit icon based on <code>fullscreenchange</code>, and is
                hidden on mobile where the API is unreliable and the browser UI
                already handles this. Each of the three icon buttons is now
                wrapped in the shared <code>HoverCard</code> (Tippy.js)
                primitive so the purpose of each icon shows on hover/focus.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Placement flow: full-screen stepper that binds quiz questions to the lessons they place out of."
              >
                Added a <code>/placement</code> route and the authoring surface
                behind it. A placement test (<code>content/placement/*.ts</code>
                ) lists{" "}
                <code>
                  definePlacementEntry(&#123; question, covers &#125;)
                </code>{" "}
                records that pair an existing <code>QuizQuestion</code> (named
                export from a lesson's <code>body.*.tsx</code>) with the{" "}
                <code>LessonId</code>s it covers. The route renders one question
                at a time on a full-screen card with a Skip button, shows the
                covered lessons alongside each question, and at the end submits
                the attempt to new <code>placement_attempt</code> +{" "}
                <code>placement_passed</code> tables — the latter joined into{" "}
                <code>applyStatuses</code> so passed lessons render as{" "}
                <em>Passed placement</em> everywhere lesson status is shown.
                Server re-grades multiple-choice, drag-to-reorder, and
                code-markdown answers so the client can't cheat its way past
                lessons. The data layer is intentionally not sharing{" "}
                <code>quiz_result</code> because the normal quiz flow is slated
                to be rebuilt in this placement's shape later.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Typed cross-lesson links: new <LessonLink to=…/> MDX component backed by a codegen'd LessonId union."
              >
                Added a way for lesson MDX to link to another lesson by stable
                slug path (<code>unit-slug/chapter-slug/lesson-slug</code>),
                checked against a <code>LessonId</code> string-literal union
                that a small Node script writes to{" "}
                <code>content/lib/lesson-ids.generated.ts</code> on every
                dev/build. The MDX-facing component in{" "}
                <code>content/lib/components/LessonLink/</code> is a thin
                wrapper over a new headless <code>LessonLink</code> in{" "}
                <code>@week0/ui</code> — rendered as a bordered button with a
                Unit › Chapter › Lesson breadcrumb. The wrapper reads a{" "}
                <code>LessonLinkContext</code> mounted by the lesson route to
                resolve titles + the locale-prefixed href, so content stays
                decoupled from paraglide.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Reading-view Prism token coverage: added the missing token classes and wired the type palette slot."
              >
                The MDX Prism stylesheet only styled a handful of token classes,
                so reading-view code blocks (Java mostly, also Python and
                markup) were leaving several Prism-emitted tokens —{" "}
                <code>variable</code>, <code>property</code>,{" "}
                <code>parameter</code>, <code>attr-name</code>,{" "}
                <code>annotation</code>, <code>namespace</code>,{" "}
                <code>regex</code>, <code>inserted</code>/<code>deleted</code>,
                plus CSS <code>atrule</code>/<code>selector</code>/
                <code>important</code> — to fall back to the surrounding prose
                color. The <code>--color-token-type</code> palette slot was also
                orphaned: <code>class-name</code> and <code>builtin</code> were
                sharing the <code>function</code> color instead of the type
                color most VS Code themes use. Expanded both{" "}
                <code>packages/editor/src/Mdx/prism-theme.css</code> and the
                parallel-but-broken{" "}
                <code>packages/ui/src/Code/prism-theme.css</code> (that one
                still referenced the <code>--color-blue</code>/
                <code>green</code>/<code>red</code> aliases that were removed
                from <code>@theme</code>, so the headless Code component was
                rendering uncolored).
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Execution overhaul: nested worker with stop + memory sampling, JSPI for real Thread.sleep, host-side stdout bridge, interpreter + warn tuning, jlink'd JDK."
              >
                Many small changes, one direction: make the Java compile+run
                pipeline fast, interruptible, and observable enough to host a
                real simulation.{" "}
                <strong>
                  Shared worker entry at{" "}
                  <code>packages/execution/src/worker.ts</code>
                </strong>{" "}
                now has a nested-worker architecture — the outer owns byte
                caches + compiled <code>WebAssembly.Module</code>s; the inner
                owns the live ristretto instance. A new{" "}
                <code>{`{type: "stop"}`}</code> request terminates the inner
                without evicting the outer's caches, so hitting Stop and Run
                again is dramatically cheaper than a cold restart. The{" "}
                <code>Providers</code> contract gained{" "}
                <code>ristrettoCoreNames</code> sourced from a build- time
                manifest (<code>@week0/runtime/cores.js</code>), so jco emitting
                a 4th core on a dep bump produces a loud build error instead of
                a silent runtime failure.{" "}
                <strong>Thread.sleep now actually sleeps.</strong> We moved jco
                transpile to <code>asyncMode: "jspi"</code> +{" "}
                <code>asyncWasiImports: true</code> +{" "}
                <code>asyncExports: ["run"]</code>, so host-side Promises from{" "}
                <code>wasi:io/poll.pollable.block</code> actually suspend the
                guest. Firefox 140+ and Chrome 137+ support this; earlier
                versions get an instantiation error at session init.{" "}
                <strong>System.out.println streaming is now near-free.</strong>{" "}
                A new <code>host::stdout</code> / <code>host::stderr</code> WIT
                import pair + Rust <code>impl Write</code> structs in{" "}
                <code>crates/runtime/src/component.rs</code> let ristretto's{" "}
                <code>java/io/FileOutputStream.writeBytes</code> intrinsic skip
                the full wasi:cli/stdout path (WASI fd_write → preview2-shim →
                per-line JS buffer → postMessage per line). Writes now cross the
                JS boundary once per PrintStream chunk instead of once per line.
                Bench: 100 printlns went from{" "}
                <strong>66.7 s → sub- second</strong> after this landed
                alongside two other fixes — the ristretto wasm now runs with{" "}
                <code>.interpreted(true)</code> (JIT warmup cost dominated for
                short programs) and the tracing filter default dropped from{" "}
                <code>info,ristretto_vm=debug</code> to <code>warn</code>{" "}
                (ristretto_vm has ~70 hot-path <code>debug!</code> sites, each a
                JSON-encode + host-boundary cross).{" "}
                <strong>JDK bundle is now jlink'd</strong> down to just{" "}
                <code>java.base</code> + <code>jdk.zipfs</code> with{" "}
                <code>--strip-debug</code>; the artifact dropped from ~140 MB
                uncompressed / ~50 MB gzipped to{" "}
                <strong>24.7 MB / 7.6 MB</strong>. Required a JDK_PIN bump to{" "}
                <code>corretto-25.0.5.1.2-min1</code>. The pipeline integration
                test went from ~33 s to <strong>~5 s cold</strong>.{" "}
                <strong>Error surface is richer:</strong>{" "}
                <code>PipelineResult</code>'s run-stage failure now carries{" "}
                <code>
                  failure: &#123; reason, message, elapsedMs, stack?, trap?,
                  memoryBytes? &#125;
                </code>
                , with reason one of <code>wasm-trap</code>,{" "}
                <code>likely-oom</code>, <code>runtime-error</code>,{" "}
                <code>stopped</code>, or <code>unknown</code>. The classifier
                lives at <code>packages/execution/src/classify.ts</code> with 9
                unit tests covering representative shapes.{" "}
                <strong>Memory is observable:</strong> the inner worker captures
                the ristretto wasm's <code>WebAssembly.Memory</code> via a
                custom <code>instantiateCore</code>, polls{" "}
                <code>buffer.byteLength</code> every ~100 ms while a run is in
                flight (JSPI's await yields let the interval fire), and forwards{" "}
                <code>{`{type: "memory", bytes}`}</code> events to the main
                thread. The dev profiler surfaces it next to the session
                indicator. New workspace member{" "}
                <code>packages/execution/dev</code> is a standalone Vite app (
                <code>just profile</code>) with a plain textarea +
                run/stop/reset for Firefox wasm profiling without the main app's
                noise. Session API gets a browser-mode test (
                <code>web/tests/session-reuse.test.ts</code>) that asserts warm{" "}
                <code>vm-run</code> is &lt; 80% of cold — documents and defends
                the caching claim. CLAUDE.md hygiene: <code>classify.ts</code>,{" "}
                <code>inner-worker.ts</code>, and <code>spawn-inner.ts</code>{" "}
                are headless modules in <code>@week0/execution</code>; no
                palette- violating colors introduced.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Theme mode default: new users land on dark; system-tracking is now an explicit opt-in."
              >
                Previously the unset state meant{" "}
                <code>prefers-color-scheme</code>, so a user who never visited
                Settings got whichever mode their OS reported. Users with
                light-themed OSes were landing in a light palette they hadn't
                picked. The mode selector now defaults to dark for the unset
                state and exposes "Follow system" as an explicit third choice
                that persists to the DB as <code>"system"</code>. The{" "}
                <code>ThemeKind</code> type picked up <code>"system"</code>, the
                SSR path treats NULL as dark (paints without a flash), and the
                client still resolves <code>matchMedia</code> only when the user
                has explicitly opted into system.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-05"
                title="Modal dimming: consistent backdrop across all modals; lesson nav opens centered."
              >
                Three fixes to the overlay layer. ModalManager's backdrop scrim
                bumped from <code>rgba(0,0,0,0.4)</code> to <code>0.6</code> for
                a more legible dim. The lesson-nav breadcrumb popover (
                <code>BreadcrumbNav</code>) was opening as a <code>panel</code>{" "}
                variant anchored top-end with no backdrop; it now opens as a
                normal centered <code>modal</code>, matching the themes picker
                and the confirm dialog. The <code>OfflineModal</code> wasn't
                actually rendering a dim at all: its <code>bg-black/40</code>{" "}
                class resolves to transparent because the global{" "}
                <code>@theme</code> block in <code>styles.css</code> wipes
                Tailwind's color namespace. Replaced with an inline{" "}
                <code>rgba</code> scrim and an inline structural box-shadow,
                mirroring how ModalManager already handles these as non-palette
                depth cues.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-04"
                title="Hardware builder: orthogonal auto-routing via libavoid-js (WebAssembly)."
              >
                Pulled in <code>libavoid-js</code> (LGPL-2.1-or-later, WASM
                build of the Avoid connector-routing library used by Inkscape
                and JointJS) as a runtime dep of <code>@week0/hardware</code>.
                New <code>routing.ts</code> exposes <code>routeCircuit()</code>{" "}
                and <code>routeNewCable()</code>: each lazily loads the WASM,
                builds a transient <code>Router</code> with every device as an
                obstacle rectangle, and routes connectors between free-point
                endpoints offset from each pin by a fixed{" "}
                <code>STUB_LENGTH</code>. Static stubs mean every wire visibly
                leaves its pin perpendicular to the device edge before
                libavoid's obstacle-avoiding + parallel-nudging takes over;
                prepending the real pin position to each returned polyline keeps
                endpoints anchored to the pin exactly. The{" "}
                <code>HardwareBuilder</code> gains an Auto-route toolbar button
                that rewrites every cable's waypoints in one transaction; manual
                waypoint placement remains an explicit override by not pressing
                the button. REUSE.toml attributes the dependency; the WASM asset
                is loaded on-demand from Vite's <code>?url</code> import, not at
                page boot.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-04"
                title="Persistent execution session + jlink'd minimal JDK: subsequent Runs skip VM/teavm cold start, bundle shrinks 140 MB → 7.6 MB gzipped."
              >
                Three compounding changes to how we run Java in the browser.{" "}
                <strong>
                  <code>@week0/execution</code> gains a{" "}
                  <code>createSession()</code> API
                </strong>{" "}
                that holds one instantiated TeaVM compiler, one instantiated
                ristretto Root, a single WASIShim, and the parsed JDK preopen
                tree across runs. Per-click cost drops to just TeaVM{" "}
                <code>compile()</code> plus <code>runtime.run()</code>; the
                ~1.3&nbsp;s wasm JIT and the ~140&nbsp;MB JDK unpack are paid
                once per tab, not per click.{" "}
                <strong>
                  <code>code-runner.worker.ts</code>
                </strong>{" "}
                now keeps the session at module scope, warms on the existing{" "}
                <code>prefetch</code> message, and exposes a new{" "}
                <code>reset</code> message to force a cold rebuild.{" "}
                <strong>
                  <code>packages/execution/dev</code>
                </strong>{" "}
                profiler surfaces cold vs warm side-by-side: each Run appends a
                column to the timings table with a <code>cold</code>/
                <code>warm</code> tag, and a Reset button drops the session so
                the next click is cold.{" "}
                <strong>JDK bundle is now jlink'd</strong> in{" "}
                <code>packages/bundling/src/commands/build-jdk.ts</code> with{" "}
                <code>
                  --add-modules java.base,jdk.zipfs --strip-debug --no-man-pages
                  --no-header-files
                </code>
                ; the bundle dropped from ~50&nbsp;MB to{" "}
                <strong>7.6 MB gzipped / 24.7 MB uncompressed</strong>, and the
                browser-mode pipeline integration test dropped from ~33&nbsp;s
                to <strong>~19&nbsp;s cold</strong>. Caching the whole{" "}
                <code>VM</code> across <code>runtime.run()</code> calls in{" "}
                <code>crates/runtime/src/component.rs</code> would cut warm
                clicks further but needs a ristretto API addition — tracked in{" "}
                <code>docs/agent-output/compiler-wasm-performance.md</code>. See
                also the CLI change: <code>JDK_PIN</code> bumped to{" "}
                <code>corretto-25.0.5.1.2-min1</code>; run{" "}
                <code>just test-pipeline</code> once online to seed the new pin
                into <code>web/.cache/bundles/</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-04"
                title="Scaffold electrical and tank-drive units; rework final-project into a scouting app."
              >
                Added two new units of placeholder lessons:{" "}
                <code>03-intro-to-electrical</code> (Basics + Signals, with
                readings on components, voltage, PWM, CAN, USB, Ethernet and
                three wiring lessons) and <code>04-tank-drive</code> (Basics +
                Programming, with intro reading, a wire-up electrical lesson,
                and four code-sim lessons). Reworked the existing{" "}
                <code>02-intro-to-java/11-final-project</code> chapter from the
                text-adventure capstone into a seven-lesson scouting-app
                capstone. All bodies are <code>&lt;LoremIpsum/&gt;</code> stubs
                for the author to fill. To support the new lesson shapes, added
                two lesson kinds (<code>electrical</code> and{" "}
                <code>code-sim</code>) to <code>content/lib/types.ts</code>,
                stub variant components under{" "}
                <code>packages/editor/src/Variants/</code>, and two new{" "}
                <code>Match</code> branches in the lesson route so each kind
                renders instead of hitting the fallthrough placeholder.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-04"
                title="Rename LanguageUsageGraph → IndustryLanguageUsageGraph and add FRCLanguageUsageGraph."
              >
                Renamed the TIOBE/Stack Overflow chart component to make its
                scope explicit (industry-wide language popularity) and added a
                sibling <code>FRCLanguageUsageGraph</code> under the same lesson
                that visualizes FRC team language usage as a doughnut chart on
                the left and a tabular breakdown on the right. Data sourced from
                the FIRST Inspires 2026 Usage Reporting Data blog post. Import
                paths and the single usage inside{" "}
                <code>03-why-java/body.en.mdx</code> updated accordingly.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-04"
                title="Playground Export now downloads a zip of the project folder."
              >
                The toolbar <code>Export</code> button used to dump a{" "}
                <code>{`{ starterId, activeFile, files }`}</code> JSON blob. It
                now produces a real <code>.zip</code> archive named{" "}
                <code>{`<starterId>.zip`}</code>, with each VFS entry written
                under a top-level folder matching the starter id so the archive
                unpacks into a single directory. Implemented with{" "}
                <code>fflate</code>'s <code>zipSync</code> (added as a{" "}
                <code>web/</code> dependency); kept inline in{" "}
                <code>playground.tsx</code> rather than promoting to a package
                since no other caller needs zip writing today.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-04"
                title="Extract compile/run pipeline into @week0/execution with sub-phase timings + browser-mode bench."
              >
                New workspace package <code>packages/execution</code> owns
                <code> compileAndRun</code>, the <code>Providers</code>{" "}
                contract, and the new <code>FsNode</code> WASI preopen shape
                previously duplicated in <code>web/src/lib/</code>. The{" "}
                <code>PipelineHooks</code> interface gains an{" "}
                <code>onTiming({`{ phase, ms }`})</code> hook that fires for
                each sub-phase of a run (<code>jdk-fetch</code>,{" "}
                <code>teavm-wasm-load</code>, <code>teavm-sdk-load</code>,{" "}
                <code>teavm-instantiate</code>, <code>teavm-compile</code>,{" "}
                <code>ristretto-cores-fetch</code>,{" "}
                <code>ristretto-instantiate</code>, <code>vm-run</code>, and{" "}
                <code>total</code>). Each phase also records a{" "}
                <code>performance.mark</code> / <code>performance.measure</code>{" "}
                pair prefixed <code>lr:exec:</code>, so Firefox/Chrome DevTools
                Performance tab shows phase boundaries lined up with wasm frames
                when profiling the playground. Added{" "}
                <code>@week0/execution/bench</code> exporting a stats harness
                plus a canonical workload corpus (hello, loops, classloader);
                the runner lives at{" "}
                <code>web/tests/pipeline-bench.test.ts</code> under a new{" "}
                <code>vitest.bench.config.ts</code> that reuses the same
                browser-mode JDK fixture plugin as <code>pipeline.test.ts</code>
                . Driven via <code>just bench-pipeline</code> or{" "}
                <code>pnpm --filter week0-web test:bench</code>. The{" "}
                <code>Providers</code> contract and all existing{" "}
                <code>onPhase</code>/<code>onLog</code> hooks are unchanged, so{" "}
                <code>code-runner.worker.ts</code> and the playground UI needed
                only import-path updates. The heaviest costs this surfaces — ~6s
                warm <code>ristretto-instantiate</code> from{" "}
                <code>Compiler::new()</code> rebuilt on every <code>run()</code>
                , plus the ~140MB JDK cold fetch — are both Rust-side and out of
                scope here; see{" "}
                <code>docs/agent-output/compiler-wasm-performance.md</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-02"
                title="Scaffold @week0/hardware — circuit builder data layer + preview canvas."
              >
                New workspace package <code>packages/hardware</code>. Pure data
                layer: UUID-keyed <code>Circuit</code> document with a sibling{" "}
                <code>cables</code> map (orthogonal polyline waypoints,
                canonical endpoint order), programmatic
                <code>DeviceConfiguration</code> registry for five v0 kinds
                (battery, PDH, motor controller, DC motor, and a placeholder
                RoboRIO), pure-function circuit helpers (
                <code>placeElement</code>, <code>moveElement</code>,
                <code>connectCable</code>, cascade-on-remove, waypoint
                canonicalization), a structured <code>Issue[]</code> validation
                surface with 11 codes covering structural errors and
                pin-kind-mismatch warnings, and deterministic{" "}
                <code>toJSON</code>/<code>fromJSON</code> with hand-written type
                guards. 43 unit tests. On top of that: a Solid caricature layer
                (<code>Generic</code> reads the registry;{" "}
                <code>CircuitPreview</code> renders a whole circuit), a palette
                + <code>HardwareBuilder</code> top-level with click-to-arm /
                click-to-place / Esc-to-cancel, and SVG pointer-capture
                drag-to-move with 10-unit grid snap. Investigation grounded in{" "}
                <code>hardware-ref/investigation/</code> (notes on the Java
                tko-electronics-sim reference) and the plan at{" "}
                <code>docs/agent-output/hardware-plan/</code>. No simulator, DRC
                validators, undo, rotation, or wire tool yet — each lands as its
                own slice.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-04"
                title="Add @week0/workbench — VS-Code-style paneling primitives."
              >
                Phase 2 of the web-IDE roadmap. New workspace package{" "}
                <code>packages/workbench</code> with a controlled layout tree (
                <code>SplitNode</code> + <code>StackNode</code>), drag-to-split
                and drag-to-reorder tabs modeled on VS Code's editor-group drop
                zones, and a palette-aware overlay. One{" "}
                <code>createDroppable</code> per tab stack with zone resolved
                from the live cursor position in the sensor store; a single
                absolutely-positioned overlay <code>div</code> whose{" "}
                <code>top/left/width/height</code> animate via CSS transitions.
                Pure tree ops + zone geometry covered by 38 vitest cases, 11
                Playwright specs exercise the drag mechanics end-to-end against
                Storybook on port 6007. No variants migrated yet — the current
                <code>CodeRunnerShell</code> continues to drive the editor;
                variant migration is a later phase.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-04"
                title="Rebrand from learnrobotics.dev to week0.dev."
              >
                Site-wide rebrand. Renamed logo SVG sources in{" "}
                <code>packages/logos/</code> (<code>learnrobotics.dev.svg</code>{" "}
                → <code>week0.dev.svg</code>, <code>lr.d.svg</code> →{" "}
                <code>w0.svg</code>), recolored the wordmark to{" "}
                <span style={{ color: "#0066b3" }}>week</span>
                <span style={{ color: "#ed1c24" }}>0</span>
                <span>.dev</span> and the square favicon to{" "}
                <span style={{ color: "#0066b3" }}>w</span>
                <span style={{ color: "#ed1c24" }}>0</span> (dropping the{" "}
                <code>.d</code> suffix on the square version), updated inline
                <code>&lt;Logo /&gt;</code> and{" "}
                <code>&lt;LogoSquare /&gt;</code> markup in{" "}
                <code>@week0/ui</code>, swept user-visible strings in routes,
                modals, prompt bundles, i18n messages and theme JSONs, rewrote
                deployment URLs in <code>web/wrangler.jsonc</code>, R2 CORS, and
                preview-host constants to <code>week0.dev</code>, updated the
                GitHub repo link to <code>github.com/week0-dev/week0.dev</code>,
                and renamed the{" "}
                <code>content/units/01-intro-to-learnrobotics</code> directory +
                its unit slug to <code>intro-to-week0</code>. Internal workspace
                package names (<code>@week0/*</code>), the D1 database name, R2
                bucket name, and Wrangler app names were left unchanged — those
                are a separate infra migration.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-01"
                title="Homepage copy + lesson-status labels moved into Paraglide."
              >
                The landing page had hard-coded English for the tagline,
                affiliation disclaimer, pre-alpha/mobile/no-JS notices, CTA
                buttons, "More coming soon" list, and the lesson-status legend.
                Added paraglide keys under <code>home_*</code> and{" "}
                <code>lesson_status_*</code> in{" "}
                <code>web/messages/{"{en,pirate}"}.json</code>, split
                prefix/suffix around <code>&lt;FIRST /&gt;</code> and the AI
                Transparency link so the <code>/pirate</code> locale renders the
                same structure in pirate voice. Refactored{" "}
                <code>@week0/ui</code>'s <code>statusLabel</code> from a static
                English <code>Record</code> into a function{" "}
                <code>statusLabel(status, labels?)</code> with{" "}
                <code>defaultStatusLabels</code> as the English fallback — keeps
                the UI package headless (no paraglide import) while letting{" "}
                <code>web/</code> callers pass a locale-aware labels record.
                Both the landing-page legend and the TopBar breadcrumb tooltip
                now feed paraglide messages into it.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-01"
                title="Offline-first progressive lesson caching."
              >
                Flipped the PWA service worker from precache-everything (10s of
                MB on install) to a Workbox-driven runtime cache that fills as
                the user navigates. Switched <code>vite-plugin-pwa</code> to{" "}
                <code>injectManifest</code> mode; the SW in{" "}
                <code>web/src/offline/sw.ts</code> only precaches the static
                icons/manifest (~76 KB) and layers Workbox{" "}
                <code>StaleWhileRevalidate</code> over same-origin JS/CSS,
                <code>CacheFirst</code> + <code>ExpirationPlugin</code> over
                wasm, images, fonts, and <code>/api/bundles/*</code> (R2 pins),
                and <code>NetworkFirst</code> for navigation HTML. A tiny{" "}
                <code>cacheDidUpdate</code> plugin posts to a{" "}
                <code>BroadcastChannel</code> so the UI reflects cache fills
                live. Added <code>web/src/offline/prefetcher.ts</code>: on each
                lesson mount, a <code>requestIdleCallback</code> walk forward
                through the current unit calls <code>router.preloadRoute</code>{" "}
                for every subsequent lesson — the TanStack Solid Router native
                path. Code and sim lessons also get their runtime JDK bundle
                nudged via a SW <code>PREFETCH</code> message (pin from{" "}
                <code>@week0/bundling/pins</code>). A new{" "}
                <code>OfflineModal</code> opens from a TopBar cloud icon: a
                split panel with "Download all lessons" on the left, "Add to
                homescreen" (captures <code>beforeinstallprompt</code>, falls
                back to iOS share-sheet hint) on the right, a live progress bar,
                and per-unit download buttons with sizes read from a{" "}
                <code>lesson-sizes.json</code> manifest generated at build time
                by a new Vite plugin. The home page CourseRow gained a
                cached-status badge driven by the Cache Storage API. Lesson
                bodies are now exposed via a <code>loadBody</code> thunk instead
                of an eager reference, prepping for per-lesson code splits.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-01"
                title="Phase 1: unified themes package — palette, picker, builder."
              >
                Shipped <code>@week0/themes</code>: a semantic palette (
                <code>app.*</code>, <code>editor.*</code>,{" "}
                <code>diagnostic.*</code>, <code>token.*</code>) that drives
                Tailwind utilities, Monaco <code>IStandaloneThemeData</code>,
                and Prism token CSS from one source of truth. Themes ship as
                JSON under <code>packages/themes/themes/</code> (VS Code
                Light/Dark, Monokai, One Dark, Night Owl, Solarized Light,
                GitHub Light/Dark) and the importer derives missing roles for
                arbitrary VS Code theme JSONs. The TopBar gained a
                paintbrush-icon picker modal; the light/dark toggle now cycles
                between the user's favorite light + dark palettes (new columns
                in <code>user_config</code>). All theme changes apply
                optimistically through <code>applyPalette</code> — colors update
                instantly, the server-fn confirmation runs in the background. A
                new Settings→Themes→New route hosts a theme builder that live-
                previews a Java Monaco editor as the author tweaks each role;
                custom themes persist per-user in a new{" "}
                <code>custom_theme</code> table. The deprecated{" "}
                <code>monaco-themes.ts</code>, <code>MonacoPrismStyle</code>,
                and the <code>user_config.theme</code> column are deleted; the
                LanguageUsageGraph migrated off its ad-hoc{" "}
                <code>resolveCssVar</code> + MutationObserver onto the new{" "}
                <code>createThemeSignal</code> helper. Vendored just the Google
                picker from <code>xbmlz/solid-color</code> (trimmed scope,
                attribution header, replacement plan documented) to power the
                builder's per-role picker.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-01"
                title="Mass migration of headless components into @week0/ui."
              >
                Moved the shared primitives out of{" "}
                <code>web/src/components</code> and{" "}
                <code>content/lib/components</code> into the previously-empty{" "}
                <code>@week0/ui</code> workspace package: from <code>web/</code>{" "}
                — <code>ActionsMenu</code>, <code>AutosaveIndicator</code>,{" "}
                <code>Code</code>, <code>ConfirmDialog</code>,{" "}
                <code>FileTree</code>, <code>FIRST</code>, <code>Logo</code>,{" "}
                <code>LogoSquare</code>, <code>ModalManager</code>,{" "}
                <code>StatusIcon</code>, <code>StatusIconHover</code>,{" "}
                <code>TransparencyLogEntry</code>; from <code>content/</code> —{" "}
                <code>Note</code>, <code>Citation</code>, <code>HoverCard</code>
                , <code>LoremIpsum</code> (the components both <code>web/</code>{" "}
                and content lessons import). Rewrote every import site across{" "}
                <code>web/</code>, <code>content/</code>, and{" "}
                <code>packages/editor</code> to pull from <code>@week0/ui</code>
                ; added <code>@week0/ui</code> as a workspace dep of those
                three. Context-reading wrappers like{" "}
                <code>ProjectFilesPanel</code>, <code>EditorActionsMenu</code>,{" "}
                <code>TopBar</code>, <code>Footer</code>, and lesson-specific
                components like <code>MarkCompletion</code> and{" "}
                <code>YouTube</code> stayed where they were — the headless rule
                from <code>CLAUDE.md</code> says app-wired components live in{" "}
                <code>web/</code> (or stay with content) and{" "}
                <code>packages/ui</code> is for pure props→JSX.{" "}
                <code>StatusIcon</code>'s <code>LessonStatus</code> is now a
                local union inside <code>packages/ui</code> instead of reaching
                into <code>~/lib/content</code>; MDX lesson files had their
                relative imports rewritten by sed. Stories were written for the
                components that didn't have one so every moved primitive now has
                at least one story in Storybook.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-01"
                title="Three-env split (development/preview/production), shared Environment util, local R2 for dev."
              >
                Three fixes that turn out to be the same bug. The{" "}
                <code>Environment</code> union was defined inline in three
                places (<code>web/src/server/env.ts</code>,{" "}
                <code>web/src/lib/environment-context.tsx</code>, inline in{" "}
                <code>__root.tsx</code>) with its own string-matching validation
                each time — now there's one{" "}
                <code>@week0/utils/environment</code> package exporting{" "}
                <code>getEnvironment(env)</code> and <code>isLocal(env)</code>;
                every consumer imports from there. The{" "}
                <code>wrangler.jsonc</code> top-level block used to be the
                preview config, so <code>pnpm dev</code>
                reported <code>ENVIRONMENT=preview</code> and "development" was
                a typed value that no config ever emitted — now the top-level is
                honestly local dev (<code>ENVIRONMENT=development</code>) with
                preview + prod as named envs; <code>pnpm deploy</code> is
                explicit <code>--env preview</code>, matching{" "}
                <code>pnpm deploy:production</code>. Renamed the prod env from{" "}
                <code>alpha</code> to <code>production</code>; the "Alpha" badge
                users see on prod is now the paraglide message{" "}
                <code>env_badge_production</code> — a product- version label
                decoupled from the env identifier, so leaving alpha changes one
                message and nothing else. With the three envs honest, the
                bundles route branches on <code>isLocal(env)</code> and reads
                from the <code>env.R2</code> binding (miniflare's local emulator
                at <code>web/.wrangler/state/v3/r2/</code>) in dev instead of
                presigning + 302'ing to real R2. New{" "}
                <code>just seed-local-r2</code> + bundling CLI subcommand{" "}
                <code>seed-local</code> populate the local bucket from the
                already-cached disk fixture (one-time ~140 MB JDK download from
                the preview deployment on first run). First-time contributors no
                longer need real R2 creds in <code>.dev.vars</code> to click
                Run. GH Actions' <code>migrate.yml</code> preview job now passes{" "}
                <code>--env preview</code> explicitly.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-12-01"
                title="Unified the playground compile/run pipeline end-to-end on one code path, tested in a real browser."
              >
                Collapsed the two parallel Java compile/run implementations
                (worker + Node test harness) onto a single provider-driven{" "}
                <code>compileAndRun()</code> in{" "}
                <code>web/src/lib/pipeline.ts</code>. The pipeline now takes a{" "}
                <code>SourceMap</code> from <code>@week0/vfs</code> and the
                active file hint, so the editor's VFS snapshot travels through
                postMessage straight to the compiler without any ad-hoc{" "}
                <code>SourceFile[]</code> re-encoding. Every invocation builds
                its own <code>WASIShim</code> with an in-memory{" "}
                <code>InMemoryFilesystemAdapter</code> and a line- buffered
                stdout/stderr stream — no module-level <code>_addPreopen</code>{" "}
                or <code>_setStdout</code> state is touched, so the browser
                worker and the test harness run the same logical code path with
                no hidden coupling. Bundle plumbing (
                <code>ensureBundle("jdk")</code>) now returns a preopen tree
                directly, in-memory-caching the parsed tar so re-runs skip
                gunzip. Dead <code>web/src/lib/teavm.ts</code> and{" "}
                <code>web/src/lib/runtime.ts</code> wrappers were deleted. The
                pipeline test moved to vitest browser mode (Playwright Chromium)
                — same module resolution the real worker gets, no Node/browser
                variant gymnastics — with a tiny dev-server plugin that serves
                the cached JDK tarball at <code>/__fixtures__/jdk/:pin</code> so
                tests don't need the preview deployment or an internet
                connection. Added a full-stack Playwright e2e (
                <code>web/e2e/compiler.spec.ts</code>) that drives the real
                editor through compile + JDK bundle fetch + ristretto run and
                asserts the stdout tab shows <code>Hello, robot!</code>.
                Established browser-mode component tests in{" "}
                <code>packages/editor/test-browser/</code>— mounts{" "}
                <code>CodeRunnerProvider</code> with a stub Worker whose{" "}
                <code>RunEvent</code>s we control, so the editor's state
                transitions (bundle fetching, log capture, tab auto-promotion,
                stop/retry) can be verified without booting the app or the
                compiler.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-21"
                title="Root cleanup: logos/ → packages/logos, infra/ → web/infra, development/ → docs."
              >
                Three housekeeping moves to thin the repo root. The logo
                generator and its colour palette are now a workspace package (
                <code>@week0/logos</code>) run via{" "}
                <code>pnpm --filter @week0/logos generate</code>. The single R2
                CORS JSON moved next to the web app that applies it. The
                misleadingly-named <code>development/</code> directory
                (long-form agent notes, not code) is now <code>docs/</code>; the
                four references in CLAUDE.md and the transparency route were
                updated to match. Also deleted <code>colors.json</code> — the
                logo generator now reads the black/white pair directly out of
                the <code>--color-primary</code> declaration in{" "}
                <code>web/src/styles.css</code>, so the Tailwind{" "}
                <code>@theme</code> block is the single source of truth.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-21"
                title="Moved webassembly/* under packages/webassembly/*."
              >
                All workspace packages now live under a single{" "}
                <code>packages/</code> tree. The two wasm-adjacent packages (
                <code>@week0/runtime</code>, <code>@week0/teavm-compiler</code>)
                moved from <code>webassembly/*</code> to{" "}
                <code>packages/webassembly/*</code>; the pnpm workspace glob,
                the justfile build/stage paths, the runtime transpile script's
                repo-root walk, the bundling CLI's <code>teavmStageDir</code>,
                and the Playwright fixture that reads staged artifacts were all
                updated. Package names and public exports are unchanged. The
                Rust <code>crates/</code> workspace stays at the repo root —
                different build system, different ergonomics.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-21"
                title="Scaffolded packages/ui (headless components) and packages/vfs (virtual filesystem) workspace packages."
              >
                Started a repo-wide refactor to pull every UI component into a
                single <code>@week0/ui</code> package with a strict headless
                rule (props in, JSX out — no context reads, no server-function
                calls). Also introduced <code>@week0/vfs</code>, a single{" "}
                <code>SourceMap</code> / <code>VFS</code> interface that the
                code-runner store, Monaco bridge, TeaVM compiler adapter, replay
                sink, and project persistence will all eventually speak in place
                of the five ad-hoc file-map shapes that exist today. The
                code-runner store is now backed by an in-memory VFS instance
                (public API unchanged). Tailwind <code>@source</code> globs, the
                Vite watcher plugin, and Storybook's stories glob were extended
                to pick up the new packages.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-21"
                title="Replay controls volume now uses a Tippy.js popover with a drag slider and percentage readout."
              >
                The volume button in <code>ReplayControls</code> now triggers an
                interactive Tippy.js popover (via the shared{" "}
                <code>HoverCard</code> primitive) containing a draggable range
                slider and a live percentage readout, replacing the previous
                inline hover slider.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-21"
                title="Quiz lessons mark the lesson finished once every question is mastered; teavm compiler filters non-.java files."
              >
                Quiz lesson pages now fire the same{" "}
                <code>markLessonFinished</code> flow that reading and code
                lessons use: when the mastered-question set covers every
                question in the quiz (either after a submission or on initial
                load if the student already answered them all), the lesson is
                recorded as complete. Separately, <code>compileJava</code> in{" "}
                <code>web/src/lib/teavm.ts</code> filters its input list to{" "}
                <code>.java</code> files before handing them to the TeaVM
                compiler, so stray markdown files in a multi-file project no
                longer get passed through to javac.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-21"
                title="Admin-authored event replay: /dev/record pipeline, R2 bundle storage, horizontally-split audio-clocked playback."
              >
                Added a three-stage recorder under <code>/dev/record</code>{" "}
                (admin-only, surfaced in the profile dropdown) that picks a
                starter, captures Monaco edits alongside microphone audio via{" "}
                <code>MediaRecorder</code>, and in a Stage 3 editor crops the
                event stream or inserts highlight / auto-pause markers before
                publishing to R2 as a content-addressed{" "}
                <code>(events.jsonl, audio.webm, metadata.json)</code> bundle.
                The hash of the bundle is the recording id — admins paste it
                into a lesson's <code>recording:</code> frontmatter. Lesson
                pages with a <code>recording:</code> value fetch the bundle on
                mount and the editor column renders a horizontal split: the
                student's live editable buffer on top, a readonly Monaco driven
                by the new <code>ReplayEngine</code> + snapshot-seek machinery
                in <code>@week0/events</code> on the bottom. An
                <code>AudioClock</code> wrapping the <code>&lt;audio&gt;</code>{" "}
                element is the authoritative timeline; the scrubber and volume
                controls in <code>ReplayControls</code> now drive the audio
                directly. Vitest coverage lands in{" "}
                <code>packages/events/test/</code> for the codec/bundle,
                snapshot engine, replay engine (including auto-pause), and the
                Stage 3 edit helpers.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Quiz UX: run/stop toggle, answered-correctly section, drag-reorder progress fix, settings clear scope, implicit reading-lesson completion."
              >
                The editor's Run button now toggles into a red Stop button while
                a program is compiling or running, showing an elapsed{" "}
                <code>Running Ns</code> status driven by a timer in the
                code-runner store. Quiz pages now split visible questions into
                an active list at the top and an "Answered correctly" section
                below the Submit button, keeping already-correct answers visible
                but out of the way. Drag-to-reorder questions no longer count
                toward the "N of M answered" progress until the user actually
                drags an item (the initial shuffle was previously treated as an
                answer). Settings' Clear lesson progress action now additionally
                deletes every row from the <code>quiz_result</code> table
                alongside the existing lesson start/finish disable and project
                detachment, and the settings copy was updated to describe the
                new behavior. Reading lessons now mount an invisible completion
                sentinel at the bottom of <code>ReadingLesson</code> so every
                reading lesson records completion when the user scrolls to the
                end, even without an explicit <code>MarkCompletion</code> in the
                MDX; the route-level sessionStorage guard keeps the firing
                idempotent when an explicit one is also present.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="One editor project can bind to multiple lessons."
              >
                The lesson-to-project binding used to be 1:1 — each lesson row
                got its own <code>project</code> table entry keyed by the full
                lesson slug. Authors now have an optional <code>project</code>{" "}
                field on <code>CodeLessonDef</code> / <code>SimLessonDef</code>;
                any lessons sharing a <code>project</code> value resolve to the
                same persisted row for a given user, letting a multi-page
                walkthrough share one working copy. DB column{" "}
                <code>project.lesson_slug</code> was renamed to{" "}
                <code>binding_key</code> (migration 0015) along with the{" "}
                <code>(user, binding_key)</code> index. The{" "}
                <code>clearAllLessonProgress</code> detach path now also
                suffixes the project title with{" "}
                <code>" (archived YYYY-MM-DD)"</code> so an archived row is
                visually distinguishable from a freshly-created one in My
                Projects after a clear + revisit.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Resizable editor panels with localStorage persistence."
              >
                Added drag handles between every column of the editor workbench
                (<code>CodeRunnerShell</code>) so users can rebalance article /
                files / editor / output widths. Three adjacent-pair resize
                handles, 6px grid columns with
                <code>pointer-events</code> and
                <code>setPointerCapture</code>; widths are clamped to a 5fr
                minimum. Each panel-layout combination (4-panel, 3-panel,
                editor+right) gets its own{" "}
                <code>editor-panel-widths:&lt;signature&gt;</code> key in{" "}
                <code>localStorage</code>, persisted on
                <code>pointerup</code>. No new deps.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Shared HoverCard primitive (Tippy.js)."
              >
                Both the content <code>Info</code> component and the lesson
                status-icon popover were clipping at the viewport edge because
                they were <code>position: absolute</code> inside a{" "}
                <code>relative</code> parent. Introduced a new shared{" "}
                <code>HoverCard</code> primitive at{" "}
                <code>content/lib/components/HoverCard/HoverCard.tsx</code>{" "}
                wrapping <code>solid-tippy</code> / Tippy.js: portaled to{" "}
                <code>document.body</code>, flips and shifts to stay in
                viewport, and renders our own Solid content (no Tippy default
                CSS). <code>Info</code> and <code>StatusIconHover</code> both
                consume it; dropped the
                <code>z-[9999]</code> hack. New deps live on the{" "}
                <code>@week0/content</code> package since Info lives there.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Lesson completion + MarkCompletion + status popover."
              >
                Added a parallel <code>lesson_finished</code> table (migration
                0014) mirroring <code>lesson_started</code>'s shape and{" "}
                <code>disabled</code> flag, backed by{" "}
                <code>recordLessonFinished</code> /{" "}
                <code>listLessonsFinished</code> /{" "}
                <code>disableAllLessonsFinished</code> and the{" "}
                <code>markLessonFinished</code> +{" "}
                <code>loadLessonsFinished</code> server fns. The index and
                in-lesson loaders now fetch started + finished in parallel via a
                new <code>buildProgress</code> helper, and{" "}
                <code>applyStatuses</code> sets <code>status = "done"</code>{" "}
                (with <code>finishedAt</code>) when a finish row exists. Dropped
                the hardcoded <code>status</code> frontmatter from all content
                lessons so the UI reflects real per-user state instead of mock
                values. New content component <code>MarkCompletion</code> fires{" "}
                <code>CompletionContext.markFinished</code> once scrolled into
                view. Reading lessons wire it straight to the server fn; code
                lessons gate on <code>completionCondition</code> (
                <code>finish</code> requires a run event + scroll past
                MarkCompletion; <code>tests</code> is a stub). The status icon
                in <code>CourseRow</code> now has an Info-style hover popover (
                <code>z-[9999]</code>) reading "You have completed this lesson.
                Started: X · Finished: Y" or the in-progress equivalent with a
                nudge for code lessons. The settings clear button also wipes
                finished rows and matching sessionStorage keys. Wrapped the "If
                you watch the video…" note in <code>why-by-hand</code> with{" "}
                <code>MarkCompletion</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Monaco theme sync in quiz code-markdown questions."
              >
                The Monaco editor embedded in <code>code-markdown</code> quiz
                questions wasn't following the app theme because{" "}
                <code>QuizLessonView</code> didn't pass <code>monacoTheme</code>{" "}
                or <code>registerThemes</code> down to <code>QuizLesson</code>.
                Added those two props to <code>QuizLessonProps</code>, threaded
                them through <code>QuizBody</code> and <code>QuizInner</code>{" "}
                into <code>CodeMarkdownPane</code>, and the route now reads from{" "}
                <code>useTheme()</code> (same pattern as{" "}
                <code>CodeLessonView</code>).
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Optional file tree in code lessons."
              >
                Code lessons can now opt into the full file-tree panel (rename /
                create / delete), the same <code>ProjectFilesPanel</code> the
                playground uses, via a new <code>showFileTree</code> boolean on{" "}
                <code>CodeLessonDef</code>. When set, the files column mounts
                open by default with a close (X) button in its header; closing
                hides the column and surfaces a sidebar-toggle icon before the
                editor pane's title to reopen it. The plumbing adds a{" "}
                <code>titleLeading</code> slot to <code>PanelFrame</code> and
                threads <code>editorTitleLeading</code> plus{" "}
                <code>filesActions</code> through <code>CodeRunnerShell</code>{" "}
                and <code>CodeRunner</code>. Lessons without the flag render
                exactly as before.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Lesson progress on home + soft clear in settings."
              >
                Extended the <code>lesson_started</code> table with a nullable{" "}
                <code>disabled</code> flag (migration 0013) and added{" "}
                <code>disableAllLessonsStarted</code> plus{" "}
                <code>detachAllLessonProjects</code> (which nulls{" "}
                <code>project.lesson_slug</code> for the user's lesson
                projects). The home-page index and in-lesson breadcrumb
                navigator both get a route loader that fetches the user's
                started-lesson ids and feeds them through a new{" "}
                <code>applyStatuses</code> helper so lessons render as "in
                progress" on first visit. After <code>markLessonStarted</code>{" "}
                succeeds the lesson route invalidates to refresh the breadcrumb.
                Settings gets a new <code>#lesson-progress</code> section with a
                two-step "Clear all lesson progress" button; clearing fires a
                new <code>clearAllLessonProgress</code> server fn, wipes the
                per-tab <code>lesson-started:</code> session-storage guards, and
                invalidates — lesson projects stay accessible from the
                playground with their titles intact.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Three-dot editor menu in code lessons."
              >
                The three-dot <code>EditorActionsMenu</code> that already lived
                in the playground editor header is now mounted in code-lesson
                views too, next to the autosave indicator. The lesson route
                builds a starter descriptor from the lesson's resolved starter
                (falling back to a synthesized <code>lesson</code>-id entry when
                a lesson has no starter), so Reset-to-starter and Export work
                the same way they do on the playground.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Lesson-started D1 table."
              >
                Added a <code>lesson_started</code> table (migration 0012) keyed
                by <code>id</code> with <code>user_id</code>,{" "}
                <code>lesson_id</code>, and <code>created_at</code>, plus an
                index on <code>user_id</code>. New data helpers{" "}
                <code>recordLessonStarted</code>,{" "}
                <code>listLessonsStarted</code>, and{" "}
                <code>hasStartedLesson</code>, exposed via{" "}
                <code>markLessonStarted</code> / <code>loadLessonsStarted</code>{" "}
                server fns. The lesson route fires{" "}
                <code>markLessonStarted</code> once per lesson per browser
                session (guarded by <code>sessionStorage</code>) on client-side
                mount, swallowing errors so unauthenticated visits don't break
                the page.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Copy Markdown visibility toggle in settings."
              >
                Added a nullable <code>show_markdown_copy</code> column on{" "}
                <code>user_config</code> (migration 0011; NULL = default shown)
                with a <code>setShowMarkdownCopy</code> server fn and a{" "}
                <code>useShowMarkdownCopy()</code> hook on the shared user
                context. Settings page gets a new, id-anchored{" "}
                <code>#markdown-copy</code> section with a switch, and the
                existing Language / Editor theme / Tab size sections picked up
                section <code>id</code>s for deep-linking. The lesson route
                computes <code>markdownUrl</code> only when the setting is on —{" "}
                <code>LessonArticlePane</code> and <code>QuizLesson</code>{" "}
                already guard on a truthy URL;{" "}
                <code>ReadingLesson.markdownUrl</code> became optional with a{" "}
                <code>&lt;Show&gt;</code> around <code>MarkdownCopy</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Unified CodeRunner (merged MarkdownRunner)."
              >
                Merged the <code>MarkdownRunner</code> variant into the renamed{" "}
                <code>CodeRunner</code> (previously <code>JavaCodeRunner</code>
                ). The right pane now switches automatically based on the active
                file's extension — a markdown preview for <code>.md</code>, the
                stdout/compile/deps tabs for <code>.java</code>. The Run button
                hides when the active file isn't runnable; the Java worker stays
                lazy so a markdown-only project never spawns one. Playground
                gets a proper tree-based files panel (the existing{" "}
                <code>FileTree</code> component wired into the store via a new{" "}
                <code>filesSlot</code> override and new <code>deleteFile</code>{" "}
                / <code>renameFile</code> methods on the store) and a three-dot
                editor-header menu with Reset-to-starter (confirmation modal) +
                Export (logs only for now). Same change lets markdown lessons
                autosave through <code>ProjectPersist</code> for free. Public
                subpath moved from{" "}
                <code>@week0/editor/variants/java-code-runner</code> to{" "}
                <code>@week0/editor/variants/code-runner</code>; the{" "}
                <code>markdown-runner</code> subpath is gone.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Tab size setting, snippet indentation, Format button."
              >
                Added a per-user <code>tab_size</code> column on{" "}
                <code>user_config</code> (migration 0010, nullable; NULL =
                default 4) with a <code>setTabSize</code> server fn and a "Tab
                size" section on <code>/settings</code> offering 2 / 4 / 8
                presets plus a Custom option that reveals a numeric input with a
                mildly snarky prompt. Exposed via a new{" "}
                <code>useTabSize()</code> hook on the shared user context.
                Threaded the accessor through both the <code>CodeRunner</code>{" "}
                and <code>MarkdownRunner</code> variants into Monaco's{" "}
                <code>tabSize</code> option (with{" "}
                <code>insertSpaces: true</code>), and through{" "}
                <code>SnippetsPane</code> / <code>SnippetCard</code> where every{" "}
                <code>\t</code> in snippet bodies is replaced with the
                configured number of spaces at copy/display time. Added a
                Prettier-backed Format button (lazy-loaded) using{" "}
                <code>prettier-plugin-java</code> for <code>.java</code> files
                and the built-in markdown parser; it honors the current tab size
                and lives in both runners' toolbars.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Per-lesson project persistence + autosave indicator."
              >
                Extended the project table with a nullable{" "}
                <code>lesson_slug</code> column + a{" "}
                <code>(user_id, lesson_slug)</code> index (migration 0009). New
                data function <code>getOrCreateLessonProject</code> and server
                fn <code>ensureUserLessonProject</code> upsert a single row per{" "}
                <code>(user, lesson_slug)</code>; the code-lesson route calls it
                on mount, seeds <code>CodeRunnerProvider</code> from the
                returned row, and mounts <code>ProjectPersist</code> with the
                pre-provisioned id. The <code>MarkdownRunner</code> branch is
                unchanged for now. Shared <code>AutosaveIndicator</code>{" "}
                component (green-dot "Saved", pulsing "Saving…", muted
                "Unsaved") lives at{" "}
                <code>web/src/components/AutosaveIndicator/</code>; both the
                playground and lesson code-editor panel headers render it via
                the new <code>editorActions</code> slot on{" "}
                <code>CodeRunnerShell</code> / <code>CodeRunner</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Playground project persistence wired to D1."
              >
                Swapped the playground's localStorage drafts for the D1-backed{" "}
                <code>project</code> table landed earlier. New{" "}
                <code>ProjectPersist</code> component lives next to{" "}
                <code>DraftPersist</code>, mounts inside{" "}
                <code>CodeRunnerProvider</code>, debounces ~300ms, creates a row
                on first edit, and updates in place after. Playground route
                accepts <code>?s=&amp;project=</code>, hydrates from{" "}
                <code>getUserProject</code> when an id is present, and rewrites
                the URL on create so reloads restore the same row. StarterPicker
                gained a "Your projects" section backed by{" "}
                <code>listUserProjects</code> (with per-row delete) and only
                renders the legacy "Local drafts" block when old localStorage
                keys are still present. New Playwright spec at{" "}
                <code>web/e2e/project-persistence.spec.ts</code> covers the edit
                → reload round-trip. Lesson-route persistence is still deferred
                pending a lesson-identity decision (see{" "}
                <code>docs/agent-output/editor-state-and-data-flow.md</code>
                ).
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="code-markdown quiz question type."
              >
                Wired up the previously type-only <code>code-markdown</code>{" "}
                question kind. Quizzes now render a Monaco markdown editor
                inline for these questions, with a Check button that runs the
                author-supplied <code>test(content)</code> and displays the
                returned string as live feedback. On submit, the answer is
                graded correct if the content is non-empty (participation-style)
                and the test's return value is stored in the result payload. New
                pane at{" "}
                <code>
                  packages/editor/src/Variants/Quiz/CodeMarkdownPane.tsx
                </code>
                ; quiz store grows a matching <code>AnswerDraft</code> case.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-20"
                title="Tabbed Chart.js language-popularity graph in the Why Java? lesson."
              >
                Added a <code>LanguageUsageGraph</code> component under{" "}
                <code>
                  content/units/01-intro-to-learnrobotics/01-orientation/components/LanguageUsageGraph/
                </code>{" "}
                that renders the top 15 languages from two sources — the Stack
                Overflow 2026 Developer Survey (ODbL 1.0) and the TIOBE Index
                for November 2026 — in a tabbed Chart.js horizontal bar chart,
                with Java visually highlighted and both sources cited inline.
                Full source data is checked in as JSON next to the component;
                truncation to top-15 happens in the component. Wired into{" "}
                <code>02-why-java.en.mdx</code>. <code>chart.js</code> was added
                as a dependency to both <code>web</code> and{" "}
                <code>content</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="Replay play/pause/seek UI stubs in the workbench toolbar."
              >
                Added a non-functional <code>ReplayControls</code> component
                (play/pause toggle + range slider + percent readout) in{" "}
                <code>packages/editor/src/Panels/</code> and wired it into both
                the <code>CodeRunner</code> and <code>MarkdownRunner</code>{" "}
                toolbars in place of the Run button. The Run/Stop affordances
                were removed from the toolbar — the store's <code>onRun</code>/
                <code>onStop</code>
                still exist for when a run surface lands elsewhere. Pure UI
                placeholder; no recorder or player is attached yet.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="Quiz submission, hints, resubmission + a11y + palette fixes."
              >
                Finished the long-planned quiz submit flow: on submit the page
                scrolls to the top, where the progress bar is replaced by a
                summary panel showing counts of correct and incorrect answers
                plus a Retake button. Submission is no longer terminal —
                questions a learner got right lock, questions they got wrong
                stay editable and surface an optional author-authored{" "}
                <code>hint</code> (new field on{" "}
                <code>MultipleChoiceQuestion</code>/
                <code>DragReorderQuestion</code>) so the learner can rework the
                answer and resubmit. The correct answer is deliberately not
                revealed. The summary is a <code>role="status"</code> live
                region and pulls focus on mount so screen reader users hear the
                result after submit. Multiple-choice panes are now proper ARIA
                radio groups (<code>role=radiogroup</code> /{" "}
                <code>role=radio</code> with <code>aria-checked</code>, roving
                <code> tabindex</code>, and arrow/Home/End key navigation)
                instead of a plain pile of buttons. Also ported the quiz UI off
                Tailwind's default <code>accent</code>/<code>emerald</code>/
                <code>rose</code> palette names (which resolved to nothing under
                this project's <code>--color-*: initial</code> reset — SVG was
                literally rendering black) onto the project's real{" "}
                <code>blue</code>/<code>green</code>/<code>red</code> tokens,
                and registered <code>packages/editor/src</code> as a Tailwind{" "}
                <code>@source</code> so classes in the editor package actually
                get emitted.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="Citation primitive for MDX lessons."
              >
                Added a <code>&lt;Citation&gt;</code> MDX component (
                <code>@week0/content/components/Citation</code>) that authors
                drop inline with <code>href</code>, <code>title</code>, and{" "}
                <code>description</code> props. It renders a numbered
                superscript marker like <code>[1]</code> that jumps to a
                "Citations" section auto-collected and rendered at the bottom of
                every reading lesson. A <code>CitationsProvider</code> +
                <code>CitationList</code> pair is wired into the{" "}
                <code>ReadingLesson</code> variant once, so lessons get the
                section for free without extra boilerplate; registrations are
                deduped by id so re-citing the same source reuses its number.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="Quiz system scaffolding."
              >
                Rebuilt the quiz pipeline end-to-end. Quiz lessons are now{" "}
                <code>.tsx</code> files in <code>/content</code>: the default
                export is a <code>defineLesson({'{ kind: "quiz", … }'})</code>{" "}
                whose <code>questions</code> array is inline, and each question
                is a named export built with <code>defineQuestion</code> so
                placement-test files can pull individual questions with full
                type-safety (<code>HelloJavaQuiz.testPrinting</code>). The
                question union covers multiple-choice, drag-to-reorder, and a
                stubbed code-and-pass-unit-test kind. A new{" "}
                <code>@week0/editor/variants/quiz</code> Variant (store +
                MC/drag/stub/results panes) renders the lesson, reusing existing{" "}
                <code>LessonNav</code> and <code>MarkdownCopy</code>. Results
                persist to a new <code>quiz_result</code> table in D1 as a JSON
                blob (one row per attempt); on reload the route fetches the
                union of correctly-answered question ids and hides them on
                retake. Four existing <code>.mdx</code> quiz stubs were renamed
                to <code>.tsx</code> with <code>questions: []</code> — the
                author still owns the pedagogy. Placement test has a minimal{" "}
                <code>definePlacementTest</code> helper only; its page and
                content are a follow-up, as is the real test runner for
                code-and-pass questions.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="Editor project persistence schema."
              >
                Added a <code>project</code> table to <code>@week0/db</code>{" "}
                (id, userId, title, nullable starterId, activeFile, files JSON
                blob, timestamps; FK cascades on user delete so the
                anonymous-user cleanup cron sweeps unclaimed drafts). Pure data
                functions in <code>packages/db/src/data/projects.ts</code> cover
                list, get, create, update, delete, and{" "}
                <code>migrateProjectsOwner</code>; the better-auth{" "}
                <code>onLinkAccount</code> hook now calls that migration so
                projects a user saved while anonymous follow them into their
                GitHub-linked account. Thin <code>createServerFn</code>{" "}
                endpoints live in <code>web/src/server/projects.ts</code> behind{" "}
                <code>requireUser()</code> and a valibot validator (title
                /activeFile length caps; files blob capped at 512 KB). Not yet
                wired to the editor — <code>CodeRunnerShell</code>'s{" "}
                <code>autoSaveId</code> prop will swap <code>DraftPersist</code>
                's localStorage for these endpoints in a follow-up.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="DB layer extracted to @week0/db."
              >
                Pulled schema, drizzle client, BetterAuth config, data
                functions, entity types, and the user/editor Solid contexts into
                a new <code>packages/db</code> workspace package (
                <code>@week0/db</code>). UI components import hooks and types
                from the main entry; <code>UserDataProvider</code> replaces the
                former
                <code>SessionProvider</code> + <code>ThemeProvider</code> pair
                and now owns session, config, and derived theme in one context.{" "}
                <code>EditorDataProvider</code> is mounted as a stub for the
                upcoming workbench state. Server functions (
                <code>createServerFn</code>) stay in{" "}
                <code>web/src/server/</code> because TanStack&apos;s server-fn
                stripping doesn&apos;t cross workspace boundaries; they&apos;re
                thin wrappers over the package&apos;s pure data functions. Split
                subpath exports (<code>/server</code> for DB primitives,{" "}
                <code>/data</code> for data fns + guards) keep the client bundle
                clean.
                <code>drizzle.config.ts</code> now points at the package schema
                path.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="Playground Stop button."
              >
                Added a Stop button next to Run on <code>/playground</code> that
                terminates the code-runner worker mid-execution. The ristretto
                VM has no in-band cancel, so interrupting a runaway program
                means tearing down the worker and letting the next Run spin up a
                fresh one.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="Content package + runtime markdown projection."
              >
                Moved <code>/content</code> into its own workspace package (
                <code>@week0/content</code>) so it can declare Solid and MDX
                dependencies directly, and exposed the lesson index builder as{" "}
                <code>createContentRegistry</code>. The plain-markdown
                projection consumed by the LLM output path moved from a
                build-time MDX AST walk to a request-time pipeline: SSR the
                lesson with a <code>MarkdownRenderContext</code> flag set, then
                run the HTML through turndown. New components (and interactive
                figures) don&apos;t need bespoke AST handlers &mdash; they
                either render semantic HTML or check{" "}
                <code>useIsMarkdownRender()</code> to emit a summary variant.
                Added a <code>LoremIpsum</code> filler component that imports
                its sibling <code>.md</code> file and an <code>Opinion</code>{" "}
                callout that round-trips through turndown as a labeled
                blockquote. Deleted <code>strip-mdx.ts</code> and{" "}
                <code>mdx-markdown.ts</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="Top bar mobile layout + status-icon reuse."
              >
                On narrow viewports the top bar now collapses the full{" "}
                <code>Logo</code> to the compact <code>LogoSquare</code> and
                moves the breadcrumb navigator to a second row under the
                administrative chrome. Height is reported to the overlay system
                via a <code>ResizeObserver</code> that writes{" "}
                <code>--topbar-h</code> on the document element, so the grid
                overlay still lands cleanly below the top bar when it grows. The
                breadcrumb panel now shows lesson state with the shared{" "}
                <code>StatusIcon</code> (same checkmark treatment as the course
                index) instead of a bespoke dot. Added mobile stories for both{" "}
                <code>TopBar</code> (390px and 320px frames, with/without
                crumbs) and <code>BreadcrumbNav</code> (inline panel +
                opened-over-host narrow views).
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-18"
                title="Overlay system + breadcrumb mega-menu."
              >
                Reworked <code>ModalManager</code> into a grid-based overlay
                system. The provider now renders a 12&times;12 grid pinned below
                the top bar (via <code>--topbar-h</code>) and{" "}
                <code>open()</code> takes options: <code>variant</code> (
                <code>modal</code> / <code>panel</code> / <code>bare</code>),{" "}
                <code>size</code> (<code>sm</code>&hellip;<code>full</code>
                ), <code>anchor</code> (nine named positions), or explicit{" "}
                <code>placement</code> with raw grid coords. Backdrop and
                dismiss behavior are per-call toggles. Lesson pages&apos;
                breadcrumb now opens through this system as a <code>panel</code>{" "}
                at <code>top-end</code>, with a reworked layout (Unit / Chapter
                on top, Lesson full-width below) and a subtler paper-style
                callout around the reading pane. Added extensive Storybook
                stories covering every size, anchor, variant, backdrop/dismiss
                combination, and the breadcrumb panel itself (default, deep
                unit, long titles, inline, all-done).
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-17"
                title="Extracted editor + events into workspace packages."
              >
                Moved the Monaco glue out of{" "}
                <code>web/src/components/editor/</code> into{" "}
                <code>packages/editor/</code> (new workspace package{" "}
                <code>@week0/editor</code>). Added a sibling{" "}
                <code>packages/events/</code> (<code>@week0/events</code>) with
                the <code>ReplayEvent</code> schema, JSON-lines codec, and a
                single <code>EventDispatcher</code> chokepoint for all future
                event sources. The editor exposes a <code>bindRecorder</code>{" "}
                helper that funnels Monaco edit/cursor/selection changes into
                the dispatcher; the playground wires it unconditionally so
                setting <code>localStorage.events:trace = "1"</code> prints a
                trace line per event. No replay UI, no routes, and no behavior
                change yet — this is the first slice of a larger
                event-record/replay feature.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-17"
                title="Admin users page: search + per-user detail dropdown."
              >
                The <code>/admin/users</code> route now accepts an optional{" "}
                <code>?q=</code> search param that filters by name, email, or
                user id (server-side LIKE, escaped). Rows are clickable and
                expand inline to a three-column detail panel: identity (id,
                verified, timestamps), linked accounts + user config, and
                session activity (active count, last-seen, 10 most recent
                sessions with IP/UA/expiry). Powered by a new{" "}
                <code>getUserDetails</code> server function in{" "}
                <code>web/src/server/admin.ts</code>; the virtualizer now
                measures per-row so expanded entries push subsequent rows down
                instead of overlapping.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-17"
                title="GitHub repo link in the top bar."
              >
                Added a repository link (<code>AiFillGithub</code> icon, same
                button styling as the theme toggle) immediately left of the
                theme toggle in <code>TopBar</code>, pointing at{" "}
                <code>github.com/kennanhunter/learnrobotics.dev</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-17"
                title="Versioned R2 CORS + infra-security workflow."
              >
                Added <code>infra/r2-cors-learn-robotics-dev-storage.json</code>{" "}
                as the checked-in CORS policy for the bundles bucket
                (allow-listing production, <code>www</code>,{" "}
                <code>preview.learnrobotics.dev</code>, and{" "}
                <code>localhost:5173</code>), and a new{" "}
                <code>infra-security</code> GitHub Actions workflow that
                reapplies every policy in <code>infra/</code> via wrangler on
                push. Needed because the browser follows the
                <code> /api/bundles/:kind/:pin</code> 302 to R2's origin, where
                CORS is evaluated against the bucket — not the worker.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-17"
                title="Collapse bundle authoring into one CLI."
              >
                Merged the per-package <code>scripts/*.mjs</code> files (teavm
                mirror/stage, runtime-bundle build/upload) into a single CLI at{" "}
                <code>packages/bundling/bin/cli.mjs</code> with subcommands{" "}
                <code>mirror-teavm</code>, <code>stage-teavm</code>,{" "}
                <code>build-jdk</code>, <code>upload-runtime</code>, and{" "}
                <code>ci</code>. The GitHub Actions workflow and justfile
                targets now both call{" "}
                <code>node packages/bundling/bin/cli.mjs</code>, so local and CI
                runs are the same code path. Deleted the empty{" "}
                <code>webassembly/runtime-bundles</code> workspace package;
                intermediate artifacts now land in{" "}
                <code>packages/bundling/dist</code>. Also fixed a wrong Corretto
                pin (<code>25.0.5.11.1</code> → <code>25.0.5.1.2</code>) that
                was 403ing in CI.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-17"
                title="Shared bundling package + admin bundle inventory."
              >
                Extracted R2 primitives (creds, AWS client, HEAD-checked upload,
                signed GET, ListObjectsV2) into a new workspace package{" "}
                <code>@week0/bundling</code> at <code>packages/bundling</code>.
                Both the teavm-javac mirror and the runtime-bundle pipeline now
                call into the same helpers; their <code>config.mjs</code> /
                <code> upload.mjs</code> / <code>stage.mjs</code> dropped to a
                dozen lines each. Added an admin panel at{" "}
                <code>/admin/bundles</code> that lists every bundle object in R2
                — kind, pin, filename, size, upload time, ETag — grouped by
                source prefix, backed by a new <code>listBucketObjects</code>{" "}
                helper in <code>web/src/server/r2.ts</code>.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-17"
                title="JDK and runtime-dependency pipeline on R2."
              >
                Renamed <code>crates/compiler</code> + the matching
                <code> @week0/compiler</code> JS package to
                <code> runtime</code> — the ristretto-backed wasm actually runs
                classes rather than producing them, and teavm already owns the
                Java-to-class step. Taught the runtime to accept a{" "}
                <code>java_home</code> preopen path + extra classpath entries so
                it stops trying to download a JDK over <code>wasi:http</code>{" "}
                (which the browser's preview2 shim doesn't serve). Added a
                general, pinned "runtime bundle" pipeline: the{" "}
                <code>packages/bundling</code> CLI builds and pushes archives to
                R2 under
                <code> bundles/&lt;kind&gt;/&lt;pin&gt;/</code>; the browser lib
                at <code>web/src/lib/bundles</code> fetches via
                <code> /api/bundles/:kind/:pin</code>, caches the bytes in
                IndexedDB, un-tars into the WASI virtual FS, and hands the mount
                paths to the runtime. JDK is the first bundle; WPILib and custom
                façades plug into the same kind/pin shape.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-17"
                title="File tree component (ported from monaco-tree)."
              >
                Ported the{" "}
                <a
                  class="underline"
                  href="https://github.com/BlueMagnificent/monaco-tree"
                >
                  monaco-tree
                </a>{" "}
                React proof-of-concept into a Solid component living at
                <code> web/src/components/FileTree</code>. The data model,
                directory-tree generator, file-icon mapping, drag-and-drop
                rules, and the vscode-icons SVG set were ported from the
                original; the tree widget itself is reimplemented in Solid
                against the app's Tailwind theme (the upstream relied on
                internal monaco 0.20 APIs that no longer exist in 0.57).
                Filesystem mutations are left as callbacks — the component emits
                intent rather than persisting anything. Headline deliverable is
                a Storybook file with 17 stories for visual fidelity.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-16"
                title="Playground compile + run moved off the main thread."
              >
                The Java compiler (teavm-javac) and the ristretto runtime now
                run inside a dedicated Web Worker, so compiling and running user
                code no longer freezes the editor. The playground UI reflects a
                three-state phase (idle / compiling / running) on the Run
                button, and logs stream from the worker as they are emitted.
                Also mirrored the teavm-javac build artifacts to R2 so the build
                stops depending on teavm.org being up.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-16"
                title="About page AI Usage section."
              >
                Added an AI Usage section to the About page linking here.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-16"
                title="AI transparency log format."
              >
                Introduced the dated log format and the{" "}
                <code class="font-mono text-sm">TransparencyLogEntry</code>{" "}
                component. Going forward, major agent-driven changes land here
                with a date and short summary.
              </TransparencyLogEntry>
              <TransparencyLogEntry
                date="2026-11-16"
                title="Frontend scaffolding."
              >
                Initial pages, Tailwind styling, and component skeletons for the
                index, About, Discord, and settings pages were drafted with an
                LLM and revised by hand.
              </TransparencyLogEntry>
              <TransparencyLogEntry date="2026-11-16" title="Mock course data.">
                Placeholder lesson titles, time estimates, and importance tags
                in the course catalog were generated as mock content and will be
                replaced with real curriculum as it's written.
              </TransparencyLogEntry>
              <TransparencyLogEntry date="2026-11-15" title="User management.">
                Temporary, needs thorough verification before going out to real
                users.
              </TransparencyLogEntry>
            </ul>
          </section>
        </div>
        <Footer />
      </main>
    </>
  );
}
