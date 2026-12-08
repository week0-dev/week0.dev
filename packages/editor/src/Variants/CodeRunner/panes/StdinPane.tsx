import { For, Show, createSignal } from "solid-js";
import { useCodeRunner } from "../code-runner-store";

export function StdinPane() {
  const store = useCodeRunner();
  const [draft, setDraft] = createSignal("");
  let inputEl: HTMLInputElement | undefined;

  const submit = (): void => {
    const line = draft();
    if (!line && store.stdinEof()) return;
    store.submitStdin(line);
    setDraft("");
    // Keep focus so users can type several lines without re-clicking.
    inputEl?.focus();
  };

  return (
    <div
      class="flex h-full w-full min-w-0 flex-col gap-2 p-3 font-mono text-xs"
      data-testid="playground-stdin"
    >
      <Show
        when={store.stdinTranscript().length > 0}
        fallback={
          <div class="text-foreground-muted">
            Type a line and press Enter to send it to the program.
          </div>
        }
      >
        <div class="flex-1 overflow-auto">
          <For each={store.stdinTranscript()}>
            {(line) => (
              <pre class="whitespace-pre-wrap text-foreground-muted">
                &gt; {line}
              </pre>
            )}
          </For>
        </div>
      </Show>
      <form
        class="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <span class="text-foreground-subtle">&gt;</span>
        <input
          ref={inputEl}
          type="text"
          class="flex-1 bg-background-offset px-2 py-1 outline-none focus:ring-1 focus:ring-accent-primary"
          value={draft()}
          disabled={store.stdinEof()}
          placeholder={store.stdinEof() ? "stream closed" : "input…"}
          onInput={(e) => setDraft(e.currentTarget.value)}
          data-testid="playground-stdin-input"
        />
        <button
          type="submit"
          class="px-2 py-1 text-accent-primary disabled:text-foreground-subtle"
          disabled={store.stdinEof()}
        >
          Send
        </button>
      </form>
    </div>
  );
}
