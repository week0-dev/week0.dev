import { paraglideMiddleware } from "~/paraglide/server.js";
import {
  isNegotiablePath,
  rewriteForMarkdown,
  withVaryAccept,
} from "./accept-markdown";

// Composed server middleware sitting between the Worker fetch entry and the
// TanStack start handler. Each step is one role, kept visually separated:
//
//   1. paraglide strips the locale prefix (/en/foo -> /foo)
//   2. accept-markdown rewrites to the markdown sibling if the client opted in
//   3. the resolver (start handler) runs on the rewritten request
//   4. we annotate with `Vary: Accept` when the original URL could have negotiated
export function siteMiddleware(
  request: Request,
  resolve: (request: Request) => Response | Promise<Response>,
): Promise<Response> {
  return paraglideMiddleware(request, async ({ request: localized }) => {
    const rewritten = rewriteForMarkdown(localized);

    const response = await resolve(rewritten);

    if (isNegotiablePath(new URL(localized.url).pathname)) {
      return withVaryAccept(response);
    }

    return response;
  });
}
