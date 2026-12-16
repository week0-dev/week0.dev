import { createFileRoute } from "@tanstack/solid-router";

function buildRobotsTxt(origin: string): string {
  return [
    "User-agent: *",
    "Disallow: /admin",
    "Disallow: /api",
    "Disallow: /dev",
    "Disallow: /settings",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}

const handler = async ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  return new Response(buildRobotsTxt(url.origin), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
};

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
