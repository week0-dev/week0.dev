import { createFileRoute, Link } from "@tanstack/solid-router";
import {
  Match,
  Suspense,
  Switch,
  createResource,
  ErrorBoundary,
  Show,
  createEffect,
  lazy,
  onCleanup,
  type Component,
} from "solid-js";
import * as v from "valibot";
import { createMemo, createSignal, onMount } from "solid-js";
import { Dynamic, isServer } from "solid-js/web";
import {
  markLessonStarted,
  markLessonFinished,
  loadLessonsStarted,
  loadLessonsFinished,
} from "~/server/lesson-started";
import { applyStatuses, buildProgress } from "~/lib/lesson-progress";
import { useRouter } from "@tanstack/solid-router";
import type { ProjectRecord } from "@week0/db";
import {
  LessonArticlePane,
  LessonNav,
  ReadingLesson,
  SnippetsPane,
} from "@week0/editor";
import {
  CodeRunner,
  CodeRunnerProvider,
  useCodeRunner,
  type CodeRunnerStore,
} from "@week0/editor/variants/code-runner";
import type { MarkdownCopyPayload } from "@week0/markdown/copy";
import { QuizLesson } from "@week0/quiz";
import { Wire } from "@week0/editor/variants/wire";
import { Simulate } from "@week0/editor/variants/simulate";
import { Practice } from "@week0/editor/variants/practice";
import { MarkdownViewer } from "@week0/editor/variants/markdown-viewer";
import { EventDispatcher, decodeEvents, type ReplayEvent } from "@week0/events";
import { getRecording } from "~/server/recordings";
import { loadQuizState, saveQuizAttempt } from "~/server/quizzes";
import { loadPlacementPassedIds } from "~/server/placement";
import { ensureUserBoundProject } from "~/server/projects";
import { ProjectPersist } from "~/components/StarterPicker";
import { AutosaveIndicator, TabFocusIndicator } from "@week0/ui";
import { EditorActionsMenu } from "~/components/EditorActionsMenu";
import { ProjectArchiveMenu } from "~/components/ProjectArchiveMenu";
import { ProjectFilesPanel } from "~/components/ProjectFilesPanel/ProjectFilesPanel";
import { TopBar } from "~/components/TopBar/TopBar";
import { Footer } from "~/components/Footer/Footer";
import { CloseIcon } from "@week0/icons/CloseIcon";
import { MenuUnfoldIcon } from "@week0/icons/MenuUnfoldIcon";
import {
  content,
  type IndexedChapter,
  type IndexedLesson,
  type IndexedUnit,
  type LessonId,
  type LessonLinkResolver,
  type LessonStatus,
  type QuizQuestion,
} from "@week0/content";
import { resolveStarter, type ResolvedStarter } from "~/lib/starters";
import * as offlinePrefetch from "@week0/offline/prefetch";
import { prefetchContext } from "~/offline/hooks";
import { createCodeRunnerWorker } from "~/workers/create-code-runner-worker";
import { createCodePracticeWorker } from "~/workers/create-code-practice-worker";
import {
  registerAllThemes as registerThemes,
  resolvePaletteId,
} from "@week0/themes";
import {
  useSession,
  useSessionMutable,
  useShowAdvanced,
  useShowHiddenCodeSections,
  useShowMarkdownCopy,
  useTabSize,
  useTheme,
} from "@week0/db";
import { setShowContributing } from "~/server/session";
import { logger } from "~/lib/logger";
import { m } from "~/paraglide/messages";
import { getLocale, getUrlOrigin, localizeHref } from "~/paraglide/runtime";
import {
  lessonJsonLd,
  breadcrumbsJsonLd,
  type Breadcrumb,
} from "@week0/jsonld";
import { pageHead } from "~/lib/page-head";
import { ogUrlFor } from "~/lib/og";
import { ensureOgServerFn } from "~/server/og";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;
const CompletionContext = content.contexts.Completion;
const LessonLinkContext = content.contexts.LessonLink;

const SearchSchema = v.object({});

export const Route = createFileRoute(
  "/units/$unitSlug/$chapterSlug/$lessonSlug",
)({
  validateSearch: (search) => v.parse(SearchSchema, search),
  staleTime: Infinity,
  head: ({ params }) => {
    const path = `/units/${params.unitSlug}/${params.chapterSlug}/${params.lessonSlug}`;
    const mdAlternate = {
      rel: "alternate",
      type: "text/markdown",
      href: `${path}.md`,
    };
    const locale = getLocale();
    const origin = getUrlOrigin();

    const hit = content.findLesson(
      content.index.get(locale),
      params.unitSlug,
      params.chapterSlug,
      params.lessonSlug,
    ) as
      | { unit: IndexedUnit; chapter: IndexedChapter; lesson: IndexedLesson }
      | undefined;
    // head() runs before the loader decides whether this lesson exists.
    // A bad slug still gets a `.md` alternate hint but no SEO payload —
    // the 404 handler takes over for the actual response.
    if (!hit) return { links: [mdAlternate] };
    const { unit, chapter, lesson } = hit;
    const canonicalUrl = `${origin}/${locale}${path}`;
    const description =
      lesson.conceptSummary?.trim() || chapter.description || SITE_DESCRIPTION;
    const crumbs: Breadcrumb[] = [
      { name: "Home", url: `${origin}/${locale}/` },
      { name: unit.title, url: `${origin}/${locale}/units/${unit.slug}` },
      { name: lesson.title, url: canonicalUrl },
    ];
    const ogCard = {
      kind: "lesson" as const,
      title: lesson.title,
      description,
      unitSlug: unit.slug,
      chapterSlug: chapter.slug,
      unitTitle: unit.title,
      chapterTitle: chapter.title,
    };
    const ogImageUrl = `${origin}${ogUrlFor(ogCard)}`;
    return pageHead({
      path,
      locales: lesson.locales,
      title: `${lesson.title} — ${SITE_NAME}`,
      description,
      ogCard,
      ogImageAlt: `${lesson.title} — ${SITE_NAME}`,
      ogType: "article",
      extraMeta: [
        // OG title overrides the site-suffix version used in <title>.
        { property: "og:title", content: `${lesson.title} — ${unit.title}` },
      ],
      extraLinks: [mdAlternate],
      jsonld: [
        lessonJsonLd({
          unit,
          chapter,
          lesson,
          origin,
          locale,
          imageUrl: ogImageUrl,
        }),
        breadcrumbsJsonLd(crumbs),
      ],
    });
  },
  // Loader only re-runs when explicitly invalidated (by markLessonStarted /
  // markLessonFinished), not on every client-side mount.
  shouldReload: false,
  loader: async ({
    params,
  }): Promise<{
    startedEntries: { lessonId: string; startedAt: number }[];
    finishedEntries: { lessonId: string; finishedAt: number }[];
    placementPassedIds: string[];
    questions: readonly QuizQuestion[] | undefined;
    starterSeed: ResolvedStarter | null;
  }> => {
    // Kick off OG image generation in parallel with the user/progress
    // loads. On cold lessons this is ~200–500 ms (Satori render); on
    // warm ones ~20 ms (R2 head). Awaited so the social-crawler fetch
    // after the HTML streams never races a half-populated R2.
    const locale = getLocale();
    const hit = content.findLesson(
      content.index.get(locale),
      params.unitSlug,
      params.chapterSlug,
      params.lessonSlug,
    ) as
      | { unit: IndexedUnit; chapter: IndexedChapter; lesson: IndexedLesson }
      | undefined;
    const ogPromise = hit
      ? ensureOgServerFn({
          data: {
            kind: "lesson" as const,
            title: hit.lesson.title,
            description:
              hit.lesson.conceptSummary?.trim() ||
              hit.chapter.description ||
              SITE_DESCRIPTION,
            unitSlug: hit.unit.slug,
            chapterSlug: hit.chapter.slug,
            unitTitle: hit.unit.title,
            chapterTitle: hit.chapter.title,
          },
        })
      : Promise.resolve({ url: undefined });

    // Quiz questions are serializable (JSON arrays) so they stay on the
    // loader. Lesson bodies are MDX Components and seroval refuses to
    // transmit functions, so the component loads them via Solid `lazy()`
    // under a Suspense boundary — see LessonBodyLoader below.
    const questionsPromise =
      hit && hit.lesson.kind === "quiz"
        ? content.loadQuizQuestions(
            hit.unit.slug,
            hit.chapter.slug,
            hit.lesson.slug,
            locale,
          )
        : Promise.resolve(undefined);
    const starterId = hit
      ? (hit.lesson as { starter?: string }).starter
      : undefined;
    const starterPromise: Promise<ResolvedStarter | null> = starterId
      ? resolveStarter(starterId).catch(() => null)
      : Promise.resolve(null);

    try {
      const [started, finished, placement, , questions, starterSeed] =
        await Promise.all([
          loadLessonsStarted(),
          loadLessonsFinished(),
          loadPlacementPassedIds(),
          ogPromise.then(() => undefined),
          questionsPromise,
          starterPromise,
        ]);
      // Fire-and-forget: now that the user is reading the lesson, pull
      // its assets (bundles, recording, body chunk) into IDB at high
      // priority. The in-flight dedup inside `@week0/offline/bundles`
      // joins any already-running background prefetch of the same
      // (kind, sha) so the user never waits twice.
      if (hit && !isServer) {
        void content
          .lessonAssets(hit.lesson, locale)
          .then((assets) =>
            offlinePrefetch.prefetchLesson(
              assets,
              prefetchContext({ priority: "high" }),
            ),
          )
          .catch(() => void 0);
      }
      return {
        startedEntries: started.map((r) => ({
          lessonId: r.lessonId,
          startedAt: r.createdAt,
        })),
        finishedEntries: finished.map((r) => ({
          lessonId: r.lessonId,
          finishedAt: r.createdAt,
        })),
        placementPassedIds: placement.lessonIds,
        questions: questions as readonly QuizQuestion[] | undefined,
        starterSeed,
      };
    } catch {
      return {
        startedEntries: [] as { lessonId: string; startedAt: number }[],
        finishedEntries: [] as { lessonId: string; finishedAt: number }[],
        placementPassedIds: [] as string[],
        questions: undefined as readonly QuizQuestion[] | undefined,
        starterSeed: null as ResolvedStarter | null,
      };
    }
  },
  component: LessonPage,
});

const lessonLog = logger.child({ scope: "lesson-route" });

type LoaderData = {
  startedEntries: { lessonId: string; startedAt: number }[];
  finishedEntries: { lessonId: string; finishedAt: number }[];
  placementPassedIds: string[];
  questions: readonly QuizQuestion[] | undefined;
  starterSeed: ResolvedStarter | null;
};

function LessonPage() {
  const params = Route.useParams();
  const router = useRouter();
  const loaderData = Route.useLoaderData() as unknown as () =>
    LoaderData | undefined;
  const session = useSession();
  const setOptimisticSession = useSessionMutable();
  const progress = createMemo(() =>
    buildProgress(
      loaderData()?.startedEntries ?? [],
      loaderData()?.finishedEntries ?? [],
    ),
  );
  const placementPassed = createMemo(
    () => new Set(loaderData()?.placementPassedIds ?? []),
  );
  const index = createMemo(() =>
    applyStatuses(
      content.index.get(getLocale()),
      progress(),
      placementPassed(),
    ),
  );
  const hit = () =>
    content.findLesson(
      index(),
      params().unitSlug,
      params().chapterSlug,
      params().lessonSlug,
    );
  // Landing on a hidden unit (Contributing) via direct link flips the
  // "Show contributing documentation" setting on so the lesson nav /
  // landing page include it from here on.
  createEffect(() => {
    const h = hit();
    const s = session();
    if (!h || !s) return;
    if (!h.unit.hidden) return;
    if (s.showContributing === true) return;
    setOptimisticSession({ showContributing: true });
    setShowContributing({ data: { showContributing: true } }).catch((err) => {
      lessonLog.error({ err }, "setShowContributing auto-flip failed");
      setOptimisticSession({ showContributing: s.showContributing });
    });
  });

  const crumbs = () => {
    const h = hit();
    if (!h) return undefined;
    return {
      index: index(),
      unit: h.unit,
      chapter: h.chapter,
      lesson: h.lesson,
    };
  };
  const neighbors = () =>
    content.findAdjacentLessons(
      index(),
      params().unitSlug,
      params().chapterSlug,
      params().lessonSlug,
    );
  const isRead = (l: { status?: LessonStatus }) =>
    l.status === "done" || l.status === "placement-passed";
  const neighborLink = (n?: ReturnType<typeof neighbors>["prev"]) =>
    n
      ? {
          href: `/units/${n.unit.slug}/${n.chapter.slug}/${n.lesson.slug}`,
          title: n.lesson.title,
          importance: n.lesson.importance,
          essential: n.lesson.importance === "essential",
          completed: isRead(n.lesson),
        }
      : undefined;
  // Skip-to-next-essential: only compute when the immediate next exists
  // and is itself non-essential — otherwise LessonNav has nothing to skip
  // past. Returns undefined when there's no later essential lesson.
  const skipLink = () => {
    const next = neighbors().next;
    if (!next || next.lesson.importance === "essential") return undefined;
    const hit = content.findNextMatchingLesson(
      index(),
      params().unitSlug,
      params().chapterSlug,
      params().lessonSlug,
      (l) => l.importance === "essential",
    );
    if (!hit) return undefined;
    return {
      href: `/units/${hit.unit.slug}/${hit.chapter.slug}/${hit.lesson.slug}`,
      title: hit.lesson.title,
      importance: hit.lesson.importance,
      essential: true,
      completed: isRead(hit.lesson),
    };
  };
  // Skip-to-unread: only compute when the immediate next is already read
  // (done/placement-passed). Returns undefined when every later lesson is
  // also already read.
  const skipUnreadLink = () => {
    const next = neighbors().next;
    if (!next || !isRead(next.lesson)) return undefined;
    const hit = content.findNextMatchingLesson(
      index(),
      params().unitSlug,
      params().chapterSlug,
      params().lessonSlug,
      (l) => !isRead(l),
    );
    if (!hit) return undefined;
    return {
      href: `/units/${hit.unit.slug}/${hit.chapter.slug}/${hit.lesson.slug}`,
      title: hit.lesson.title,
      importance: hit.lesson.importance,
      essential: hit.lesson.importance === "essential",
      completed: false,
    };
  };
  createEffect(() => {
    if (isServer) return;
    const h = hit();
    if (!h) return;
    const lessonId = `${params().unitSlug}/${params().chapterSlug}/${params().lessonSlug}`;
    const key = `lesson-started:${lessonId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    // Fire-and-forget. We deliberately don't `router.invalidate()` here:
    // re-reading the loader would cost ~5 extra D1 statements for a row we
    // just wrote. The UI reads this lesson as "in progress" via the
    // sessionStorage key for the current tab, and a cold reload will pick
    // up the server-side state. Other tabs stay stale until they reload —
    // acceptable staleness for progress pings.
    void markLessonStarted({ data: { lessonId } }).catch(() => {
      sessionStorage.removeItem(key);
    });
  });

  // Background bundle prefetch is kicked off by `__root.tsx`'s
  // `onMount` — walking forward from the current lesson at low
  // priority. The route loader's high-priority `prefetchLesson` call
  // (above) handles the active lesson's assets; no per-route mount
  // prefetch is needed here.

  const lessonId = () =>
    `${params().unitSlug}/${params().chapterSlug}/${params().lessonSlug}`;

  function fireMarkFinished() {
    if (isServer) return;
    const id = lessonId();
    const key = `lesson-finished:${id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    // Fire-and-forget; see the matching note in the mark-started effect.
    void markLessonFinished({ data: { lessonId: id } }).catch(() => {
      sessionStorage.removeItem(key);
    });
  }

  const lessonLinkResolver = (): LessonLinkResolver => ({
    resolve: (to: LessonId) => {
      const [u, c, l] = to.split("/");
      if (!u || !c || !l) return undefined;
      const h = content.findLesson(index(), u, c, l);
      if (!h) return undefined;
      return {
        href: `/units/${u}/${c}/${l}`,
        unitTitle: h.unit.title,
        chapterTitle: h.chapter.title,
        lessonTitle: h.lesson.title,
      };
    },
  });

  const showMarkdownCopy = useShowMarkdownCopy();
  const markdownUrl = (): string | undefined =>
    showMarkdownCopy()
      ? localizeHref(
          `/api/content/md/${params().unitSlug}/${params().chapterSlug}/${params().lessonSlug}?for=copy`,
        )
      : undefined;

  // The lesson body is an MDX Component — seroval can't ship it across
  // the loader -> SSR -> client boundary, so we resolve it in the
  // component via Solid `lazy()`. Memoized per (unitSlug, chapterSlug,
  // lessonSlug, locale) so sibling navigation re-triggers the load.
  const lessonBody = createMemo<Component>(() => {
    const u = params().unitSlug;
    const c = params().chapterSlug;
    const l = params().lessonSlug;
    const h = hit();
    if (!h || h.lesson.kind === "quiz") return () => null;
    return lazy(() =>
      content
        .loadLessonBody(u, c, l, getLocale())
        .then((C) => ({ default: C })),
    );
  });

  return (
    <div class="grid h-dvh grid-rows-[auto_1fr]">
      <TopBar crumbs={crumbs()} />
      <LessonLinkContext.Provider value={lessonLinkResolver()}>
        {/* Key the body subtree by lesson id so sibling-lesson nav
            (which keeps the same `<Match>` branch mounted, e.g.
            reading → reading) deterministically remounts the lesson
            view. Without this, SPA nav from the breadcrumb modal
            updates the URL but leaves the previous lesson's body
            rendered. */}
        <Show when={lessonId()} keyed>
          {() => (
            <Switch>
              <Match when={!hit()}>
                <main class="overflow-y-auto">
                  <NotFound />
                </main>
              </Match>
              <Match when={hit() && hit()!.lesson.kind === "reading"}>
                <main class="overflow-y-auto">
                  <CompletionContext.Provider
                    value={{ markFinished: fireMarkFinished }}
                  >
                    <ReadingLessonView
                      title={hit()!.lesson.title}
                      Body={lessonBody()}
                      markdownUrl={markdownUrl()}
                      prev={neighborLink(neighbors().prev)}
                      next={neighborLink(neighbors().next)}
                      skip={skipLink()}
                      skipUnread={skipUnreadLink()}
                      recordingId={
                        (hit()!.lesson as { recording?: string }).recording
                      }
                      lessonId={lessonId()}
                    />
                  </CompletionContext.Provider>
                  <Footer />
                </main>
              </Match>
              <Match
                when={
                  hit() &&
                  (hit()!.lesson.kind === "code" ||
                    hit()!.lesson.kind === "console" ||
                    hit()!.lesson.kind === "practice")
                }
              >
                <main class="min-h-0">
                  <ErrorBoundary
                    fallback={(err, reset) => {
                      console.error("[lesson route] CodeLessonView threw", err);
                      return (
                        <div class="p-8 text-sm">
                          <div class="font-mono text-diagnostic-error">
                            Code lesson crashed:{" "}
                            {err instanceof Error ? err.message : String(err)}
                          </div>
                          <pre class="mt-4 whitespace-pre-wrap text-xs text-foreground-muted">
                            {err instanceof Error ? err.stack : ""}
                          </pre>
                          <button
                            type="button"
                            onClick={reset}
                            class="mt-4 rounded border border-background-offset px-3 py-1 text-xs"
                          >
                            retry
                          </button>
                        </div>
                      );
                    }}
                  >
                    <CodeLessonView
                      variant={
                        hit()!.lesson.kind as "code" | "console" | "practice"
                      }
                      lesson={hit()!.lesson}
                      Body={lessonBody()}
                      resolved={loaderData()?.starterSeed ?? null}
                      lessonSlug={`${params().unitSlug}/${params().chapterSlug}/${params().lessonSlug}`}
                      markdownUrl={markdownUrl()}
                      prev={neighborLink(neighbors().prev)}
                      next={neighborLink(neighbors().next)}
                      skip={skipLink()}
                      skipUnread={skipUnreadLink()}
                      onMaybeFinished={fireMarkFinished}
                    />
                  </ErrorBoundary>
                </main>
              </Match>
              <Match when={hit() && hit()!.lesson.kind === "simulate"}>
                <main class="min-h-0">
                  <ErrorBoundary
                    fallback={(err, reset) => (
                      <div class="p-8 text-sm">
                        <div class="font-mono text-diagnostic-error">
                          Simulate lesson crashed:{" "}
                          {err instanceof Error ? err.message : String(err)}
                        </div>
                        <button
                          type="button"
                          onClick={reset}
                          class="mt-4 rounded border border-background-offset px-3 py-1 text-xs"
                        >
                          retry
                        </button>
                      </div>
                    )}
                  >
                    <CodeLessonView
                      variant="simulate"
                      lesson={hit()!.lesson}
                      Body={lessonBody()}
                      resolved={loaderData()?.starterSeed ?? null}
                      lessonSlug={`${params().unitSlug}/${params().chapterSlug}/${params().lessonSlug}`}
                      markdownUrl={markdownUrl()}
                      prev={neighborLink(neighbors().prev)}
                      next={neighborLink(neighbors().next)}
                      skip={skipLink()}
                      skipUnread={skipUnreadLink()}
                      onMaybeFinished={fireMarkFinished}
                    />
                  </ErrorBoundary>
                </main>
              </Match>
              <Match when={hit() && hit()!.lesson.kind === "wire"}>
                <main class="min-h-0">
                  <CompletionContext.Provider
                    value={{ markFinished: fireMarkFinished }}
                  >
                    <WireLessonView
                      lesson={hit()!.lesson}
                      Body={lessonBody()}
                      resolved={loaderData()?.starterSeed ?? null}
                      lessonSlug={`${params().unitSlug}/${params().chapterSlug}/${params().lessonSlug}`}
                      prev={neighborLink(neighbors().prev)}
                      next={neighborLink(neighbors().next)}
                      skip={skipLink()}
                      skipUnread={skipUnreadLink()}
                    />
                  </CompletionContext.Provider>
                </main>
              </Match>
              <Match when={hit() && hit()!.lesson.kind === "quiz"}>
                <main class="overflow-y-auto pb-24">
                  <QuizLessonView
                    lesson={
                      hit()!.lesson as Extract<
                        NonNullable<
                          ReturnType<typeof content.findLesson>
                        >["lesson"],
                        { kind: "quiz" }
                      >
                    }
                    questions={loaderData()?.questions ?? []}
                    markdownUrl={markdownUrl()}
                    prev={neighborLink(neighbors().prev)}
                    next={neighborLink(neighbors().next)}
                    skip={skipLink()}
                    skipUnread={skipUnreadLink()}
                    onMaybeFinished={fireMarkFinished}
                  />
                </main>
              </Match>
              <Match when={hit()}>
                <main class="overflow-y-auto">
                  <Placeholder
                    kind={hit()!.lesson.kind}
                    title={hit()!.lesson.title}
                  />
                </main>
              </Match>
            </Switch>
          )}
        </Show>
      </LessonLinkContext.Provider>
    </div>
  );
}

type NeighborLink =
  | {
      href: string;
      title: string;
      importance: import("@week0/content").LessonImportance;
      essential: boolean;
      completed: boolean;
    }
  | undefined;

function CodeLessonView(props: {
  /** Which workbench variant to mount. `code` is the plain Java
   * toolchain surface (CodeRunner); `simulate` is the simulator variant
   * that reuses CodeRunner's child components through the shared shell;
   * `practice` mounts the Practice variant with the `practice-field`
   * bundle on the classpath via its own worker (see
   * `createCodePracticeWorker`). `console` mounts the same worker as
   * `code`; the variant flag only partitions its persisted layout. */
  variant: "code" | "simulate" | "console" | "practice";
  lesson: NonNullable<ReturnType<typeof content.findLesson>>["lesson"];
  Body: Component;
  /** Starter resolved in the route loader (contents + metadata) or
   * `null` when the lesson has no `starter:` field or resolution
   * failed. */
  resolved: ResolvedStarter | null;
  lessonSlug: string;
  markdownUrl: string | undefined;
  prev: NeighborLink;
  next: NeighborLink;
  skip: NeighborLink;
  skipUnread: NeighborLink;
  onMaybeFinished: () => void;
}) {
  const { effectiveTheme, favoriteLight, favoriteDark } = useTheme();
  const monacoThemeName = () =>
    resolvePaletteId({
      favoriteLight: favoriteLight(),
      favoriteDark: favoriteDark(),
      effectiveKind: effectiveTheme(),
    });
  const tabSize = useTabSize();
  const showHiddenCode = useShowHiddenCodeSections();
  const hideWeek0Regions = () => !showHiddenCode();
  const showAdvanced = useShowAdvanced();
  const dispatcher = new EventDispatcher();

  const lesson = props.lesson;
  const starterId = (lesson as { starter?: string }).starter;
  const resolved = props.resolved;
  const bindingKey =
    (lesson as { project?: string }).project ?? props.lessonSlug;
  const completionCondition = (
    lesson as {
      completionCondition?: { kind: "finish" } | { kind: "tests" };
    }
  ).completionCondition ?? { kind: "finish" };

  // "finish" needs both: code ran at least once AND user scrolled past
  // the <MarkCompletion> sentinel in the article. "tests" is a stub.
  //
  // Markdown-only starters (CodeRunner only renders the Run button when
  // the active file is Java, so there's no way for the user to fire a
  // "run" event on an `.md` lesson) are seeded as already-run; completion
  // then depends solely on scrolling past the sentinel.
  const isMarkdownOnlyLesson = resolved?.language === "markdown";
  const [hasRun, setHasRun] = createSignal(isMarkdownOnlyLesson);
  const [scrolledEnd, setScrolledEnd] = createSignal(false);
  createEffect(() => {
    if (completionCondition.kind !== "finish") return;
    if (hasRun() && scrolledEnd()) props.onMaybeFinished();
  });
  onMount(() => {
    const unsub = dispatcher.subscribe((e) => {
      if (e.type === "run") setHasRun(true);
    });
    onCleanup(unsub);
  });
  const completionCtxValue = { markFinished: () => setScrolledEnd(true) };
  const showFileTree =
    (lesson as { showFileTree?: boolean }).showFileTree === true;
  const [fileTreeOpen, setFileTreeOpen] = createSignal(true);

  const snippets =
    (
      lesson as {
        snippets?: readonly {
          title: string;
          description?: string;
          language?: "java" | "markdown";
          body: readonly string[];
          group?: string;
        }[];
      }
    ).snippets ?? [];

  const articleSlot = () => (
    <CodeLessonArticle
      Body={props.Body}
      markdownUrl={props.markdownUrl}
      footer={
        <LessonNav
          prev={props.prev}
          next={props.next}
          skip={props.skip}
          skipUnread={props.skipUnread}
        />
      }
    />
  );

  const snippetItems = () =>
    snippets.map((s, i) => ({
      id: `${i}`,
      title: s.title,
      description: s.description,
      language: s.language ?? "java",
      body: s.body,
      group: s.group,
    }));

  const snippetsSlot =
    snippets.length > 0
      ? () => <SnippetsPane snippets={snippetItems()} tabSize={tabSize} />
      : undefined;

  const toolbarLeft = () => (
    <ProjectArchiveMenu
      title={lesson.title}
      mode="lesson"
      starter={{
        id: starterId ?? "lesson",
        files: starterSeed.files,
        activeFile: starterSeed.activeFile,
      }}
    />
  );

  // Markdown-only lessons used to live on a separate MarkdownRunner, but
  // CodeRunner now renders the markdown preview automatically whenever the
  // active file ends in `.md`. One variant means one persistence path
  // (ProjectPersist + the project table) and markdown lessons autosave for
  // free.
  const starterSeed = resolved
    ? { files: resolved.files, activeFile: resolved.activeFile }
    : {
        files: { "Main.java": DEFAULT_CODE_LESSON_SOURCE },
        activeFile: "Main.java",
      };

  // Client-only: resolve the user's saved project for this lesson (or create
  // one), then mount the provider with the right seed. Mirrors the
  // playground's gate so SSR/hydration agree on the fallback.
  const [project, setProject] = createSignal<ProjectRecord | null>(null);
  const [loading, setLoading] = createSignal(true);
  onMount(async () => {
    try {
      const row = await ensureUserBoundProject({
        data: {
          bindingKey,
          seed: {
            title: lesson.title,
            starterId: starterId ?? null,
            activeFile: starterSeed.activeFile,
            files: starterSeed.files,
          },
        },
      });
      setProject(row);
    } catch {
      /* fall back to starter without persistence */
    } finally {
      setLoading(false);
    }
  });

  const [savedAt, setSavedAt] = createSignal<number | null>(null);
  const [dirtyAt, setDirtyAt] = createSignal<number | null>(null);

  // If the lesson declares a `recording:` id, fetch the R2 bundle client-side
  // and hand it to CodeRunner. The CodeRunner renders the split playback UI.
  const recordingId = (lesson as { recording?: string }).recording;
  const [recordingPayload, setRecordingPayload] = createSignal<{
    events: readonly ReplayEvent[];
    audioUrl: string;
    lessonId: string;
    recordingId: string;
  } | null>(null);
  onMount(async () => {
    if (!recordingId) return;
    try {
      const rec = await getRecording({ data: { id: recordingId } });
      const events = decodeEvents(rec.eventsText);
      setRecordingPayload({
        events,
        audioUrl: rec.audioUrl,
        lessonId: props.lessonSlug,
        recordingId,
      });
    } catch (err) {
      console.error("[lesson] failed to load recording", err);
    }
  });

  return (
    <Show
      when={!loading()}
      fallback={
        <div class="flex h-full w-full items-center justify-center text-xs text-foreground-muted">
          Loading lesson…
        </div>
      }
    >
      <CompletionContext.Provider value={completionCtxValue}>
        <CodeRunnerProvider
          starter={
            project()
              ? { files: project()!.files, activeFile: project()!.activeFile }
              : starterSeed
          }
          createWorker={
            props.variant === "practice"
              ? createCodePracticeWorker
              : createCodeRunnerWorker
          }
          anticipatedImports={
            (lesson as { anticipatedImports?: readonly string[] })
              .anticipatedImports
          }
        >
          <Show when={project()}>
            {(row) => (
              <ProjectPersist
                starterId={starterId ?? "lesson"}
                starterTitle={lesson.title}
                projectId={row().id}
                bindingKey={bindingKey}
                onSaved={setSavedAt}
                onDirty={setDirtyAt}
              />
            )}
          </Show>
          <Dynamic
            component={
              resolved?.language === "markdown"
                ? MarkdownViewer
                : props.variant === "simulate"
                  ? Simulate
                  : props.variant === "practice"
                    ? Practice
                    : CodeRunner
            }
            monacoTheme={monacoThemeName}
            tabSize={tabSize}
            hideWeek0Regions={hideWeek0Regions}
            registerThemes={registerThemes}
            dispatcher={dispatcher}
            recording={recordingPayload() ?? undefined}
            articleSlot={articleSlot}
            snippetsSlot={snippetsSlot}
            toolbarLeft={toolbarLeft}
            filesSlot={
              showFileTree && fileTreeOpen()
                ? () => <ProjectFilesPanel />
                : undefined
            }
            filesActions={
              showFileTree && fileTreeOpen()
                ? () => (
                    <button
                      type="button"
                      aria-label="Hide file tree"
                      title="Hide file tree"
                      onClick={() => setFileTreeOpen(false)}
                      class="text-foreground-muted hover:text-foreground"
                    >
                      <CloseIcon class="h-3.5 w-3.5" />
                    </button>
                  )
                : undefined
            }
            editorTitleLeading={
              showFileTree && !fileTreeOpen()
                ? () => (
                    <button
                      type="button"
                      aria-label="Show file tree"
                      title="Show file tree"
                      onClick={() => setFileTreeOpen(true)}
                      class="text-foreground-muted hover:text-foreground"
                    >
                      <MenuUnfoldIcon class="h-3.5 w-3.5" />
                    </button>
                  )
                : undefined
            }
            editorActions={() => (
              <>
                <Show when={project()}>
                  <AutosaveIndicator savedAt={savedAt()} dirtyAt={dirtyAt()} />
                </Show>
                <TabFocusModeChip />
                <EditorActionsMenu
                  starter={{
                    id: starterId ?? "lesson",
                    title: lesson.title,
                    files: starterSeed.files,
                    activeFile: starterSeed.activeFile,
                  }}
                />
              </>
            )}
            showAdvanced={showAdvanced}
            layoutStorageKey={(() => {
              if (resolved?.language === "markdown")
                return "workbench:markdown-viewer";
              const base = {
                code: "code-runner",
                simulate: "simulate",
                console: "console",
                practice: "practice",
              }[props.variant];
              return `workbench:${base}`;
            })()}
            labels={{
              article: "Lesson",
              run: m.playground_run(),
              compiling: m.playground_compiling(),
              running: m.playground_running(),
              loadingEditor: m.playground_loading_editor(),
              enterEditor: m.playground_enter_editor(),
            }}
          />
        </CodeRunnerProvider>
      </CompletionContext.Provider>
    </Show>
  );
}

function TabFocusModeChip() {
  const store = useCodeRunner();
  return <TabFocusIndicator enabled={store.tabFocusMode()} />;
}

const BLANK_WIRE_CIRCUIT = JSON.stringify({
  version: 1,
  elements: {},
  cables: {},
});

function WireLessonView(props: {
  lesson: NonNullable<ReturnType<typeof content.findLesson>>["lesson"];
  Body: Component;
  resolved: ResolvedStarter | null;
  lessonSlug: string;
  prev: NeighborLink;
  next: NeighborLink;
  skip: NeighborLink;
  skipUnread: NeighborLink;
}) {
  const lesson = props.lesson;
  const starterId = (lesson as { starter?: string }).starter;
  const resolved = props.resolved;
  const bindingKey =
    (lesson as { project?: string }).project ?? props.lessonSlug;

  // Wire starters may or may not ship their own hardware.json. When a
  // starter file list exists we trust it; otherwise seed a single
  // hardware.json with a blank circuit. ProjectPersist picks up either
  // shape identically because the vfs doesn't care about extensions.
  const starterSeed = resolved
    ? { files: resolved.files, activeFile: resolved.activeFile }
    : {
        files: { "hardware.json": BLANK_WIRE_CIRCUIT },
        activeFile: "hardware.json",
      };

  const articleSlot = () => (
    <LessonArticlePane
      Body={props.Body}
      footer={
        <LessonNav
          prev={props.prev}
          next={props.next}
          skip={props.skip}
          skipUnread={props.skipUnread}
        />
      }
    />
  );

  const toolbarLeft = () => (
    <ProjectArchiveMenu
      title={lesson.title}
      mode="lesson"
      starter={{
        id: starterId ?? "lesson",
        files: starterSeed.files,
        activeFile: starterSeed.activeFile,
      }}
    />
  );

  const [project, setProject] = createSignal<ProjectRecord | null>(null);
  const [loading, setLoading] = createSignal(true);
  onMount(async () => {
    try {
      const row = await ensureUserBoundProject({
        data: {
          bindingKey,
          seed: {
            title: lesson.title,
            starterId: starterId ?? null,
            activeFile: starterSeed.activeFile,
            files: starterSeed.files,
          },
        },
      });
      setProject(row);
    } catch {
      /* fall back to starter without persistence */
    } finally {
      setLoading(false);
    }
  });

  const [savedAt, setSavedAt] = createSignal<number | null>(null);
  const [dirtyAt, setDirtyAt] = createSignal<number | null>(null);
  void savedAt;
  void dirtyAt;

  // Mirror the recording-fetch pattern from the code-lesson view. If
  // the lesson's meta declares `recording:`, fetch events + audio and
  // thread them into Wire; the student watches a frozen canvas that
  // the replay engine animates.
  const recordingId = (lesson as { recording?: string }).recording;
  const [recordingPayload, setRecordingPayload] = createSignal<{
    events: readonly ReplayEvent[];
    audioUrl: string;
  } | null>(null);
  onMount(async () => {
    if (!recordingId) return;
    try {
      const rec = await getRecording({ data: { id: recordingId } });
      const events = decodeEvents(rec.eventsText);
      setRecordingPayload({ events, audioUrl: rec.audioUrl });
    } catch (err) {
      console.error("[lesson] failed to load wire recording", err);
    }
  });

  return (
    <Show
      when={!loading()}
      fallback={
        <div class="flex h-full w-full items-center justify-center text-xs text-foreground-muted">
          Loading lesson…
        </div>
      }
    >
      <CodeRunnerProvider
        starter={
          project()
            ? { files: project()!.files, activeFile: project()!.activeFile }
            : starterSeed
        }
      >
        <Show when={project() && !recordingPayload()}>
          {(row) => (
            <ProjectPersist
              starterId={starterId ?? "lesson"}
              starterTitle={lesson.title}
              projectId={row().id}
              bindingKey={bindingKey}
              onSaved={setSavedAt}
              onDirty={setDirtyAt}
            />
          )}
        </Show>
        <Wire
          articleSlot={articleSlot}
          toolbarLeft={toolbarLeft}
          layoutStorageKey="workbench:wire"
          recording={recordingPayload() ?? undefined}
        />
      </CodeRunnerProvider>
    </Show>
  );
}

type QuizLessonType = Extract<
  NonNullable<ReturnType<typeof content.findLesson>>["lesson"],
  { kind: "quiz" }
>;

function QuizLessonView(props: {
  lesson: QuizLessonType;
  questions: readonly QuizQuestion[];
  markdownUrl: string | undefined;
  prev: NeighborLink;
  next: NeighborLink;
  skip: NeighborLink;
  skipUnread: NeighborLink;
  onMaybeFinished: () => void;
}) {
  const { effectiveTheme, favoriteLight, favoriteDark } = useTheme();
  const monacoThemeName = () =>
    resolvePaletteId({
      favoriteLight: favoriteLight(),
      favoriteDark: favoriteDark(),
      effectiveKind: effectiveTheme(),
    });
  const [state, { refetch }] = createResource(
    () => props.lesson.id,
    (quizId) => loadQuizState({ data: { quizId } }),
  );
  const mastered = () => new Set(state()?.mastered ?? []);
  createEffect(() => {
    const m = mastered();
    const qs = props.questions;
    if (qs.length === 0) return;
    if (qs.every((q) => m.has(q.id))) {
      props.onMaybeFinished();
    }
  });

  return (
    <Show
      when={!state.loading}
      fallback={
        <section class="mx-auto max-w-3xl px-6 py-16 text-sm text-foreground-muted">
          Loading quiz…
        </section>
      }
    >
      <QuizLesson
        quizId={props.lesson.id}
        title={props.lesson.title}
        questions={props.questions}
        mastered={mastered()}
        markdownUrl={props.markdownUrl}
        prev={props.prev}
        next={props.next}
        skip={props.skip}
        skipUnread={props.skipUnread}
        monacoTheme={monacoThemeName}
        registerThemes={registerThemes}
        onSubmit={async (result) => {
          await saveQuizAttempt({
            data: {
              quizId: result.quizId,
              submittedAt: result.submittedAt,
              answers: result.answers,
            },
          });
          void refetch();
        }}
      />
    </Show>
  );
}

// Wrapper that reads the CodeRunner store (available because articleSlot is
// rendered inside CodeRunnerProvider) and feeds the student's code + output
// into MarkdownCopy via LessonArticlePane.
function CodeLessonArticle(props: {
  Body: import("solid-js").Component;
  markdownUrl: string | undefined;
  footer: import("solid-js").JSX.Element;
}) {
  const store = useCodeRunner();
  const getCopyPayload = (): MarkdownCopyPayload | null => {
    if (!props.markdownUrl) return null;
    return {
      code: codeFromStore(store),
      output: outputFromStore(store),
    };
  };
  return (
    <LessonArticlePane
      Body={props.Body}
      markdownUrl={props.markdownUrl}
      footer={props.footer}
      getCopyPayload={getCopyPayload}
    />
  );
}

function codeFromStore(store: CodeRunnerStore): string | undefined {
  const files = store.files();
  const entries = Object.entries(files);
  if (entries.length === 0) return undefined;
  if (entries.length === 1) return entries[0]![1];
  // Multi-file lessons: join with per-file headers so the model can tell
  // files apart. Put the active file first.
  const active = store.activeFile();
  const ordered = entries.some(([n]) => n === active)
    ? [
        ...entries.filter(([n]) => n === active),
        ...entries.filter(([n]) => n !== active),
      ]
    : entries;
  return ordered
    .map(([n, body]) => `// ===== ${n} =====\n${body}`)
    .join("\n\n");
}

function outputFromStore(store: CodeRunnerStore): string | undefined {
  const parts: string[] = [];
  const compileErr = store.compileError();
  if (compileErr) parts.push(`Compile error:\n${compileErr}`);
  const diags = store.diagnostics();
  if (diags.length > 0) {
    const lines = diags.map(
      (d) =>
        `${d.fileName}:${d.lineNumber}${d.columnNumber ? `:${d.columnNumber}` : ""} ${d.severity}: ${d.message}`,
    );
    parts.push(`Diagnostics:\n${lines.join("\n")}`);
  }
  const stdout = store.stdout();
  if (stdout.trim()) parts.push(`stdout:\n${stdout}`);
  const failure = store.runFailure();
  if (failure) {
    parts.push(`Run failure (${failure.reason}): ${failure.message}`);
  }
  return parts.length > 0 ? parts.join("\n\n") : undefined;
}

const DEFAULT_CODE_LESSON_SOURCE = `class Main {
    public static void main(String[] args) {
        System.out.println("Hello, robot!");
    }
}
`;

function NotFound() {
  return (
    <section class="mx-auto max-w-3xl px-6 py-16 text-center">
      <p class="font-mono text-xs uppercase tracking-widest text-foreground-muted">
        Not found
      </p>
      <h1 class="mt-2 text-2xl font-semibold tracking-tight">No such lesson</h1>
      <p class="mt-2 text-sm text-foreground-muted">
        That unit, chapter, or lesson isn't in the content tree.
      </p>
      <Link
        to="/"
        class="mt-6 inline-block rounded border border-background-offset px-4 py-2 text-sm hover:bg-background-offset"
      >
        Back to home
      </Link>
    </section>
  );
}

function ReadingLessonView(props: {
  title: string;
  Body: import("solid-js").Component;
  markdownUrl?: string;
  prev?: ReturnType<typeof neighborLinkHelper>;
  next?: ReturnType<typeof neighborLinkHelper>;
  skip?: ReturnType<typeof neighborLinkHelper>;
  skipUnread?: ReturnType<typeof neighborLinkHelper>;
  recordingId?: string;
  lessonId: string;
}) {
  const [recording, setRecording] = createSignal<{
    events: readonly ReplayEvent[];
    audioUrl: string;
    lessonId: string;
    recordingId: string;
  } | null>(null);

  onMount(async () => {
    if (!props.recordingId) return;

    try {
      const rec = await getRecording({ data: { id: props.recordingId } });
      setRecording({
        events: decodeEvents(rec.eventsText),
        audioUrl: rec.audioUrl,
        lessonId: props.lessonId,
        recordingId: props.recordingId,
      });
    } catch (err) {
      console.error("[lesson] failed to load reading recording", err);
    }
  });

  return (
    <ReadingLesson
      title={props.title}
      Body={props.Body}
      markdownUrl={props.markdownUrl}
      prev={props.prev}
      next={props.next}
      skip={props.skip}
      skipUnread={props.skipUnread}
      recording={recording() ?? undefined}
    />
  );
}

// Helper type used by ReadingLessonView; `neighborLink` is declared inside
// LessonPage above and its return type isn't exported, so this inline
// function lets TypeScript infer it for the ReadingLessonView props.
function neighborLinkHelper(n?: {
  unitSlug: string;
  chapterSlug: string;
  lessonSlug: string;
  title: string;
  importance: import("@week0/content").LessonImportance;
  essential: boolean;
  completed: boolean;
}) {
  return n
    ? {
        href: `/units/${n.unitSlug}/${n.chapterSlug}/${n.lessonSlug}`,
        title: n.title,
        importance: n.importance,
        essential: n.essential,
        completed: n.completed,
      }
    : undefined;
}

function Placeholder(props: { kind: string; title: string }) {
  return (
    <section class="mx-auto max-w-3xl px-6 py-16">
      <h1 class="text-2xl font-semibold tracking-tight">{props.title}</h1>
      <p class="mt-4 text-sm text-foreground-muted">
        {props.kind} lessons aren't rendered yet.
      </p>
      <Link
        to="/"
        class="mt-6 inline-block rounded border border-background-offset px-4 py-2 text-sm hover:bg-background-offset"
      >
        Back to home
      </Link>
    </section>
  );
}
