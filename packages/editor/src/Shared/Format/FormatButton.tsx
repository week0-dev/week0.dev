import { createSignal, Show } from "solid-js";
import { formatSource, type FormatLanguage } from "./format";

export type FormatButtonProps = {
  language: FormatLanguage;
  tabSize: () => number;
  getValue: () => string;
  setValue: (next: string) => void;
};

export function FormatButton(props: FormatButtonProps) {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  async function onClick() {
    const source = props.getValue();
    const startedAt = performance.now();
    console.info("[FormatButton] start", {
      language: props.language,
      tabSize: props.tabSize(),
      sourceLength: source.length,
    });
    setPending(true);
    setError(null);
    try {
      const formatted = await formatSource(
        source,
        props.language,
        props.tabSize(),
      );
      props.setValue(formatted);
      console.info("[FormatButton] applied", {
        language: props.language,
        sourceLength: source.length,
        formattedLength: formatted.length,
        changed: formatted !== source,
        elapsedMs: Math.round(performance.now() - startedAt),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      console.error("[FormatButton] error", err);
      console.error("[FormatButton] error details", {
        language: props.language,
        message,
        name: err instanceof Error ? err.name : undefined,
        stack: err instanceof Error ? err.stack : undefined,
        cause: err instanceof Error ? err.cause : undefined,
        elapsedMs: Math.round(performance.now() - startedAt),
        raw: err,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <div class="flex items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        disabled={pending()}
        class="inline-flex items-center gap-1 rounded border border-background-offset px-2 py-1 text-xs hover:bg-background-offset disabled:opacity-60"
        title={`Format with Prettier (${props.language})`}
      >
        {pending() ? "Formatting…" : "Format"}
      </button>
      <Show when={error()}>
        <span
          class="truncate text-xs text-diagnostic-error"
          title={error() ?? undefined}
          aria-live="polite"
        >
          format failed
        </span>
      </Show>
    </div>
  );
}
