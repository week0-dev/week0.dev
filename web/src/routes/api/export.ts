import { createFileRoute } from "@tanstack/solid-router";
import { zipSync } from "fflate";
import {
  listCustomThemes,
  listLessonsFinished,
  listLessonsStarted,
  listPlacementAttempts,
  listPlacementPassed,
  listProjectsWithFiles,
  listAllQuizResults,
  readOwnExport,
  requireUser,
} from "@learnrobotics/db/data";
import { logger } from "~/lib/logger";

const log = logger.child({ scope: "export" });

const README = `week0.dev — account export
===================================

This archive is a dump of every row of your data the site stores. Nothing
secret is inside: OAuth access/refresh tokens, your current sign-in cookies,
and server-side logs are intentionally excluded.

Layout
------

- account.json          Your user row and which OAuth providers are linked.
                        Anonymous accounts have "accounts": [].
- settings.json         Your theme favorites, custom prompts, tab size, and
                        UI toggles.
- lesson-progress.json  Lessons you've started and finished (soft-deleted
                        markers are already filtered out).
- quiz-results.json     Every quiz attempt you've submitted.
- custom-themes.json    Color palettes you've authored.
- placement.json        Placement-test attempts and lessons you've placed
                        out of.
- projects/<slug>-<id>/ One directory per code project. _meta.json has
                        title/activeFile/timestamps; the remaining files
                        are your source files at their original paths.

Generated at: EXPORT_TIMESTAMP
`;

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base.length > 0 ? base.slice(0, 48) : "project";
}

const handler = async () => {
  const user = await requireUser();
  log.info({ userId: user.id }, "export: building dump");

  const [
    ownBundle,
    projects,
    lessonsStarted,
    lessonsFinished,
    quizResults,
    customThemes,
    placementAttempts,
    placementPassed,
  ] = await Promise.all([
    readOwnExport(user.id),
    listProjectsWithFiles(user.id),
    listLessonsStarted(user.id),
    listLessonsFinished(user.id),
    listAllQuizResults(user.id),
    listCustomThemes(user.id),
    listPlacementAttempts(user.id),
    listPlacementPassed(user.id),
  ]);

  const encoder = new TextEncoder();
  const now = new Date();
  const timestamp = now.toISOString();
  const shortDate = timestamp.slice(0, 10).replace(/-/g, "");
  const input: Record<string, Uint8Array> = {};

  const putJson = (path: string, value: unknown) => {
    input[path] = encoder.encode(JSON.stringify(value, null, 2) + "\n");
  };

  input["README.md"] = encoder.encode(
    README.replace("EXPORT_TIMESTAMP", timestamp),
  );
  putJson("account.json", {
    user: ownBundle.user,
    accounts: ownBundle.accounts,
  });
  putJson("settings.json", ownBundle.config);
  putJson("lesson-progress.json", {
    started: lessonsStarted,
    finished: lessonsFinished,
  });
  putJson("quiz-results.json", quizResults);
  putJson("custom-themes.json", customThemes);
  putJson("placement.json", {
    attempts: placementAttempts,
    passed: placementPassed,
  });

  const usedSlugs = new Set<string>();
  for (const p of projects) {
    const shortId = p.id.replace(/-/g, "").slice(0, 8);
    let slug = `${slugify(p.title)}-${shortId}`;
    // Belt-and-suspenders: shortId is already enough to disambiguate, but
    // dedupe anyway if two projects somehow produced the same directory.
    let n = 2;
    while (usedSlugs.has(slug)) slug = `${slugify(p.title)}-${shortId}-${n++}`;
    usedSlugs.add(slug);

    const dir = `projects/${slug}`;
    putJson(`${dir}/_meta.json`, {
      id: p.id,
      title: p.title,
      starterId: p.starterId,
      bindingKey: p.bindingKey,
      activeFile: p.activeFile,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    });
    for (const [path, content] of Object.entries(p.files)) {
      const normalized = path.replace(/^\/+/, "");
      input[`${dir}/${normalized}`] = encoder.encode(content);
    }
  }

  // fflate returns a Uint8Array backed by its own ArrayBuffer; copy into
  // a fresh one so the Response body sees an exact-size slice (same guard
  // used in playground.tsx:275).
  const zipped = zipSync(input, { level: 6 });
  const bytes = new Uint8Array(zipped.byteLength);
  bytes.set(zipped);

  const idChunk = user.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12) || "user";
  const filename = `week0-export-${idChunk}-${shortDate}.zip`;

  log.info(
    {
      userId: user.id,
      bytes: bytes.byteLength,
      projects: projects.length,
    },
    "export: zip built",
  );

  return new Response(bytes, {
    status: 200,
    headers: {
      "content-type": "application/zip",
      "content-length": String(bytes.byteLength),
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
};

export const Route = createFileRoute("/api/export")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
