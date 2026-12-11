import { createFileRoute } from "@tanstack/solid-router";
import { Footer } from "~/components/Footer/Footer";
import { TopBar } from "~/components/TopBar/TopBar";
// @ts-ignore
import WorkbenchDocs from "@week0/workbench/docs";

export const Route = createFileRoute("/primitives/workbench")({
  component: WorkbenchDocsPage,
});

function WorkbenchDocsPage() {
  return (
    <>
      <TopBar />
      <main class="mx-auto max-w-3xl px-6 py-12 prose dark:prose-invert">
        <h1 class="text-3xl font-semibold tracking-tight">Workbench</h1>
        <WorkbenchDocs />
      </main>
      <Footer />
    </>
  );
}
