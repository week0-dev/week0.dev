// Landing + picker for the playground. The actual editor shell lives
// in `/playground/java`. This root route is only the gateway - pick a
// starter, then open the editor.

import { createFileRoute, useNavigate } from "@tanstack/solid-router";
import * as v from "valibot";
import { Show } from "solid-js";
import { TopBar } from "~/components/TopBar/TopBar";
import { StarterPicker } from "~/components/StarterPicker";
import { PlaygroundLanding } from "~/components/PlaygroundLanding";
import { CompletedProjectsPicker } from "~/components/CompletedProjectsPicker";
import { pageHead } from "~/lib/head/page-head";
import { webPageJsonLd } from "@week0/jsonld";
import { content } from "@week0/content";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;
import { LOCALES } from "@week0/i18n";
import { reqLocale } from "@week0/i18n/server";
import { currentOrigin } from "~/lib/head/current-origin";

const PickSchema = v.picklist(["java", "open", "completed"]);

const SearchSchema = v.object({
  pick: v.optional(PickSchema),
});

export const Route = createFileRoute("/playground")({
  validateSearch: (search) => v.parse(SearchSchema, search),
  head: () => {
    const title = `Playground - ${SITE_NAME}`;
    const description = `Compile and run Java in the browser. Pick a starter and start writing code - no setup, no download.`;
    return pageHead({
      path: "/playground",
      locales: LOCALES,
      title,
      description,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: title,
      jsonld: webPageJsonLd({
        origin: currentOrigin(),
        locale: reqLocale(),
        path: "/playground",
        name: title,
        description,
      }),
    });
  },
  component: Playground,
});

function Playground() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const pickScreen = () => {
    const p = search().pick;
    if (p === "java") {
      return <StarterPicker view="starters" openStarterTo="/playground/java" />;
    }
    if (p === "open") {
      return <StarterPicker view="projects" openStarterTo="/playground/java" />;
    }
    if (p === "completed") return <CompletedProjectsPicker />;
    return (
      <PlaygroundLanding
        onStartJava={() =>
          navigate({ to: "/playground", search: { pick: "java" } })
        }
        onOpenExisting={() =>
          navigate({ to: "/playground", search: { pick: "open" } })
        }
        onReferenceCompleted={() =>
          navigate({ to: "/playground", search: { pick: "completed" } })
        }
      />
    );
  };

  return (
    <div class="grid h-dvh grid-rows-[auto_1fr]">
      <TopBar />
      <main class="min-h-0">
        <Show when={true}>{pickScreen()}</Show>
      </main>
    </div>
  );
}
