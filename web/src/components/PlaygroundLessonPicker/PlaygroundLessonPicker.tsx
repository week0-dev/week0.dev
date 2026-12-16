import {
  createMemo,
  createResource,
  createSignal,
  For,
  onMount,
  Show,
} from "solid-js";
import { LessonArticlePane } from "@week0/editor";
import { iterLessons } from "@week0/metadata/tree";
import { content } from "@week0/content";
import { getLocale } from "~/paraglide/runtime";
import {
  getContentIndex,
  type IndexedChapter,
  type IndexedLesson,
  type IndexedNonQuizLesson,
  type IndexedUnit,
} from "~/lib/content";

type LessonOption = {
  readonly key: string;
  readonly label: string;
  readonly unitSlug: string;
  readonly chapterSlug: string;
  readonly lessonSlug: string;
  readonly lesson: IndexedNonQuizLesson;
};

function flattenLessonOptions(locale: string): LessonOption[] {
  const out: LessonOption[] = [];
  for (const { unit, chapter, lesson } of iterLessons<
    IndexedLesson,
    IndexedChapter,
    IndexedUnit
  >(getContentIndex(locale as never))) {
    if (lesson.kind === "quiz") continue;
    out.push({
      key: `${unit.slug}/${chapter.slug}/${lesson.slug}`,
      label: `${unit.title} · ${chapter.title} · ${lesson.title}`,
      unitSlug: unit.slug,
      chapterSlug: chapter.slug,
      lessonSlug: lesson.slug,
      lesson: lesson as IndexedNonQuizLesson,
    });
  }
  return out;
}

export type PlaygroundLessonPickerProps = {
  /** localStorage key for the user's last-selected lesson. Separate
   * keys per playground route so Code and Simulate playgrounds remember
   * their own picks. */
  storageKey: string;
};

/** Mounts inside a CodeRunner-shell `articleSlot`: a dropdown of every
 * non-quiz lesson plus the selected one's body rendered below.
 * Selection persists in localStorage so revisits land back on whatever
 * the user last read. */
export function PlaygroundLessonPicker(props: PlaygroundLessonPickerProps) {
  const options = createMemo(() => flattenLessonOptions(getLocale()));

  const [selected, setSelected] = createSignal<string | null>(null);

  onMount(() => {
    const stored =
      typeof localStorage !== "undefined"
        ? localStorage.getItem(props.storageKey)
        : null;
    const opts = options();
    if (stored && opts.some((o) => o.key === stored)) {
      setSelected(stored);
    } else if (opts.length > 0) {
      setSelected(opts[0]!.key);
    }
  });

  const persist = (key: string) => {
    setSelected(key);
    try {
      localStorage.setItem(props.storageKey, key);
    } catch {
      // quota / private mode — drop silently
    }
  };

  const activeOption = () => options().find((o) => o.key === selected());

  // Wave 4: lesson bodies no longer live on the index; load them lazily
  // through the content namespace. Wave 5 wires the SW IDB route for the
  // generated body chunks.
  const [body] = createResource(
    () => {
      const opt = activeOption();
      if (!opt) return null;
      return {
        unitSlug: opt.unitSlug,
        chapterSlug: opt.chapterSlug,
        lessonSlug: opt.lessonSlug,
        locale: getLocale(),
      };
    },
    async (args) => {
      if (!args) return null;
      return content.loadLessonBody(
        args.unitSlug,
        args.chapterSlug,
        args.lessonSlug,
        args.locale,
      );
    },
  );

  return (
    <div class="relative flex h-full flex-col">
      <header class="sticky top-0 z-10 flex items-center gap-2 border-b border-app-border bg-background px-3 py-2">
        <label
          for="playground-lesson-select"
          class="text-xs text-foreground-muted"
        >
          Lesson
        </label>
        <select
          id="playground-lesson-select"
          value={selected() ?? ""}
          onChange={(e) => persist(e.currentTarget.value)}
          class="min-w-0 flex-1 rounded border border-background-offset bg-background px-2 py-1 text-xs"
        >
          <For each={options()}>
            {(opt) => <option value={opt.key}>{opt.label}</option>}
          </For>
        </select>
      </header>
      <div class="min-h-0 flex-1 overflow-hidden">
        <Show
          when={activeOption() && body()}
          fallback={
            <div class="p-5 text-xs italic text-foreground-muted">
              Pick a lesson to read alongside your code.
            </div>
          }
        >
          <LessonArticlePane Body={body()!} />
        </Show>
      </div>
    </div>
  );
}
