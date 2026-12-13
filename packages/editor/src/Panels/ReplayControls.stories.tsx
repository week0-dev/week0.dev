import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js";
import { decodeEvents, type ReplayEvent } from "@week0/events";
import { createReplayController, type ReplayController } from "@week0/replay";
import { ReplayControls } from "./ReplayControls";

/**
 * Fixture: recording for advanced-java / draw-a-field / drawing-the-field.
 *
 * The `.events.jsonl` sibling is committed under `web/public/__fixtures__/`.
 * The `.audio.webm` is gitignored (7MB). To fetch it locally for this story:
 *
 *   cd web && pnpm wrangler r2 object get \
 *     learn-robotics-dev-storage/recordings/e48a4cf6b9295df059489574722a1153368187a86e7a5d4203cda8861d7a5675/audio.webm \
 *     --local --file public/__fixtures__/drawing-the-field.audio.webm
 */
const EVENTS_URL = "/__fixtures__/drawing-the-field.events.jsonl";
const AUDIO_URL = "/__fixtures__/drawing-the-field.audio.webm";

const meta: Meta = {
  title: "Panels/ReplayControls",
  parameters: { layout: "centered" },
};
export default meta;
type Story = StoryObj;

function DrawingTheFieldStory() {
  const [events, setEvents] = createSignal<readonly ReplayEvent[] | null>(null);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [controller, setController] = createSignal<ReplayController | null>(
    null,
  );
  let audioEl: HTMLAudioElement | undefined;

  onMount(async () => {
    try {
      const res = await fetch(EVENTS_URL);
      if (!res.ok) throw new Error(`events fetch ${res.status}`);
      setEvents(decodeEvents(await res.text()));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  });

  createEffect(() => {
    const evs = events();
    if (!evs || !audioEl || controller()) return;
    setController(createReplayController({ events: evs, audio: audioEl }));
  });

  return (
    <div
      style={{
        width: "720px",
        padding: "24px",
        background: "var(--palette-app-background, #111)",
        border: "1px solid var(--palette-app-border, #333)",
        "border-radius": "8px",
      }}
    >
      <Show when={loadError()}>
        <div
          style={{
            padding: "12px",
            "font-family": "monospace",
            "font-size": "12px",
            color: "var(--palette-diagnostic-errorForeground, #f55)",
          }}
        >
          Failed to load events: {loadError()}
        </div>
      </Show>
      <Show when={!events() && !loadError()}>
        <div
          style={{
            padding: "12px",
            "font-family": "monospace",
            "font-size": "12px",
            color: "var(--palette-app-foregroundMuted, #888)",
          }}
        >
          Loading events…
        </div>
      </Show>
      <ReplayControls
        controller={controller() ?? undefined}
        events={events() ?? []}
      />
      <Show when={events()}>
        <audio
          ref={(el) => (audioEl = el)}
          src={AUDIO_URL}
          preload="auto"
          onError={() =>
            setLoadError(
              `audio load failed — see story header for the wrangler command to fetch ${AUDIO_URL}`,
            )
          }
          class="hidden"
        />
      </Show>
    </div>
  );
}

export const DrawingTheField: Story = {
  name: "Drawing the field (real recording)",
  render: () => <DrawingTheFieldStory />,
};
