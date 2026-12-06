import { onCleanup, onMount } from "solid-js";
import { useCompletion } from "@learnrobotics/content/completion";

/**
 * Fires `markFinished` on the surrounding `CompletionContext` as soon
 * as this element scrolls into view. Drop it at the bottom of any
 * lesson article so authors don't have to sprinkle explicit
 * `<MarkCompletion>` markers — `markFinished` is idempotent at the
 * route layer (sessionStorage guard in `fireMarkFinished`), so an
 * explicit component earlier in the body still works; this one just
 * fires later and the duplicate call is a no-op.
 */
export function ImplicitCompletionSentinel() {
  const completion = useCompletion();
  let ref: HTMLDivElement | undefined;
  onMount(() => {
    if (!ref || !completion) return;
    const el = ref;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            completion.markFinished();
            observer.disconnect();
            return;
          }
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    onCleanup(() => observer.disconnect());
  });
  return <div ref={ref} aria-hidden="true" class="h-px w-full" />;
}
