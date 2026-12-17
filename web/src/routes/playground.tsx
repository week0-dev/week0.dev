// Landing + picker for the playground. The actual editor shell lives
// in two sibling routes: `/playground/java` (lean worker) and
// `/playground/simulate` (WPILib bundle). This root route is only the
// gateway - pick a target variant, then pick a starter.

import { createFileRoute, useNavigate } from "@tanstack/solid-router";
import * as v from "valibot";
import { Show } from "solid-js";
import { TopBar } from "~/components/TopBar/TopBar";
import { StarterPicker } from "~/components/StarterPicker";
import { PlaygroundLanding } from "~/components/PlaygroundLanding";
import { CompletedProjectsPicker } from "~/components/CompletedProjectsPicker";
import { pageHead } from "~/lib/page-head";
import { webPageJsonLd } from "@week0/jsonld";
import { content } from "@week0/content";

const { SITE_NAME, SITE_DESCRIPTION } = content.site;
import { getLocale, getUrlOrigin, locales } from "~/paraglide/runtime";

const PickSchema = v.picklist(["java", "simulate", "open", "completed"]);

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
      locales,
      title,
      description,
      ogCard: { kind: "home", description: SITE_DESCRIPTION },
      ogImageAlt: title,
      jsonld: webPageJsonLd({
        origin: getUrlOrigin(),
        locale: getLocale(),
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

  // Which editor subroute a chosen starter opens into. Java is the
  // default; the "Start a WPILib project" tile flips this so starter
  // picks land in the WPILib-bearing worker.
  const starterTarget = (): "/playground/java" | "/playground/simulate" =>
    search().pick === "simulate" ? "/playground/simulate" : "/playground/java";

  const pickScreen = () => {
    const p = search().pick;
    if (p === "java" || p === "simulate") {
      return <StarterPicker view="starters" openStarterTo={starterTarget()} />;
    }
    if (p === "open") {
      // Project rows remember their originating starter id, not the
      // variant they were last opened in. Default re-opens to /java;
      // users who want sim re-open can re-navigate manually. (If this
      // becomes a pain, persist last-used variant on the row.)
      return <StarterPicker view="projects" openStarterTo="/playground/java" />;
    }
    if (p === "completed") return <CompletedProjectsPicker />;
    return (
      <PlaygroundLanding
        onStartJava={() =>
          navigate({ to: "/playground", search: { pick: "java" } })
        }
        onStartWpilib={() =>
          navigate({ to: "/playground", search: { pick: "simulate" } })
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
