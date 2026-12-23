import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { useNavigate, useRouter } from "@tanstack/solid-router";
import {
  markLessonFinished,
  markLessonNotStarted,
} from "~/server/handlers/user/lesson-started";
import { m } from "@week0/i18n/messages";

export function createLessonRowContextMenu(
  /** Locale-prefixed absolute path, used by new-tab + copy-link. */
  getHref: () => string | undefined,
  getLessonId: () => string | undefined,
  /** Unprefixed in-app path for client-side nav on Open. Falls back to a
   * full-page load via `getHref()` when absent. */
  getTo?: () => string | undefined,
) {
  const [menu, setMenu] = createSignal<{ x: number; y: number } | null>(null);
  const router = useRouter();
  const navigate = useNavigate();

  const onContextMenu = (e: MouseEvent) => {
    if (!getHref() || !getLessonId()) return;
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY });
  };

  const openHere = () => {
    const to = getTo?.();
    if (to) {
      void navigate({ to });
      return;
    }
    const h = getHref();
    if (h) window.location.href = h;
  };
  const openNewTab = () => {
    const h = getHref();
    if (h) window.open(h, "_blank", "noopener,noreferrer");
  };
  const copyLink = () => {
    const h = getHref();
    if (!h) return;
    const abs = new URL(h, window.location.origin).toString();
    void navigator.clipboard.writeText(abs);
  };
  const markCompleted = () => {
    const id = getLessonId();
    if (!id) return;
    void markLessonFinished({ data: { lessonId: id } }).then(() =>
      router.invalidate(),
    );
  };
  // Don't clear the `lesson-started:${id}` / `lesson-finished:${id}` session
  // flags: the lesson-page effects use them to dedup auto-marking per tab, so
  // clearing would race the user's explicit "mark not started" back to
  // "in-progress" on the next render.
  const markNotStarted = () => {
    const id = getLessonId();
    if (!id) return;
    void markLessonNotStarted({ data: { lessonId: id } }).then(() =>
      router.invalidate(),
    );
  };

  const Menu = () => (
    <Show when={menu()}>
      {(pos) => (
        <LessonRowContextMenu
          x={pos().x}
          y={pos().y}
          onClose={() => setMenu(null)}
          onOpen={openHere}
          onOpenNewTab={openNewTab}
          onCopyLink={copyLink}
          onMarkCompleted={markCompleted}
          onMarkNotStarted={markNotStarted}
        />
      )}
    </Show>
  );

  return { onContextMenu, Menu };
}

function LessonRowContextMenu(props: {
  x: number;
  y: number;
  onClose: () => void;
  onOpen: () => void;
  onOpenNewTab: () => void;
  onCopyLink: () => void;
  onMarkCompleted: () => void;
  onMarkNotStarted: () => void;
}) {
  let rootRef!: HTMLDivElement;

  const onDocMouseDown = (e: MouseEvent) => {
    if (rootRef && !rootRef.contains(e.target as Node)) props.onClose();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") props.onClose();
  };
  const onScroll = () => props.onClose();

  onMount(() => {
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
  });
  onCleanup(() => {
    document.removeEventListener("mousedown", onDocMouseDown);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("scroll", onScroll, { capture: true });
  });

  const run = (fn: () => void) => () => {
    fn();
    props.onClose();
  };

  return (
    <Portal>
      <div
        ref={rootRef}
        class="fixed z-[60] min-w-[200px] rounded border border-background-offset bg-background py-1 text-sm shadow-lg"
        style={{ left: `${props.x}px`, top: `${props.y}px` }}
        role="menu"
      >
        <MenuItem label={m.lesson_action_open()} onClick={run(props.onOpen)} />
        <MenuItem
          label={m.lesson_action_open_new_tab()}
          onClick={run(props.onOpenNewTab)}
        />
        <MenuItem
          label={m.lesson_action_copy_link()}
          onClick={run(props.onCopyLink)}
        />
        <Separator />
        <MenuItem
          label={m.lesson_action_mark_completed()}
          onClick={run(props.onMarkCompleted)}
        />
        <MenuItem
          label={m.lesson_action_mark_not_started()}
          onClick={run(props.onMarkNotStarted)}
        />
      </div>
    </Portal>
  );
}

function MenuItem(props: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      class="block w-full px-3 py-1.5 text-left hover:bg-background-offset"
      onClick={props.onClick}
      role="menuitem"
    >
      {props.label}
    </button>
  );
}

function Separator() {
  return <div class="my-1 h-px bg-background-offset" />;
}
