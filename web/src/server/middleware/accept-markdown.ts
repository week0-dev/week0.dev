// Content negotiation for `Accept: text/markdown`. The site already publishes
// a markdown representation of every indexable page (/llms.txt for the
// course index; sibling `.md` routes for lessons, faq, privacy, terms); this
// module just maps the HTML URLs to their markdown siblings when the client
// opts in via Accept, so a crawler flips one header instead of rewriting
// URLs.

// Browsers don't send `text/markdown` in Accept, so any mention is an
// explicit opt-in - full q-value parsing isn't worth the dependency.
export function wantsMarkdown(request: Request): boolean {
  const accept = request.headers.get("accept");
  if (!accept) return false;
  return /\btext\/markdown\b/i.test(accept);
}

const SIBLING_MD_PATHS = new Set([
  "/faq",
  "/privacy-policy",
  "/terms-of-service",
]);

const LESSON_PATH = /^\/units\/[^/]+\/[^/]+\/[^/]+$/;

function markdownTargetFor(pathname: string): string | null {
  if (pathname === "/") return "/llms.txt";
  if (SIBLING_MD_PATHS.has(pathname)) return `${pathname}.md`;
  if (LESSON_PATH.test(pathname)) return `${pathname}.md`;
  return null;
}

// Returns true for paths that could have negotiated - i.e. HTML URLs with a
// known markdown sibling. The caller uses this to decide whether to add
// `Vary: Accept` to the response, so direct hits on `/llms.txt` or `*.md`
// (one-representation URLs) don't carry a misleading Vary.
export function isNegotiablePath(pathname: string): boolean {
  return markdownTargetFor(pathname) !== null;
}

export function rewriteForMarkdown(request: Request): Request {
  if (!wantsMarkdown(request)) return request;
  const url = new URL(request.url);
  const target = markdownTargetFor(url.pathname);
  if (target === null) return request;
  url.pathname = target;
  return new Request(url, request);
}

// Paraglide already appends its own Vary fields when URL-locale strategy is
// in play (see paraglide/server.js `getVaryFields`), so we merge rather than
// overwrite.
export function withVaryAccept(response: Response): Response {
  const existing = response.headers.get("vary");
  const parts = existing
    ? existing
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  if (parts.some((p) => p.toLowerCase() === "accept")) return response;
  parts.push("Accept");
  const next = new Response(response.body, response);
  next.headers.set("Vary", parts.join(", "));
  return next;
}
