// Universal deployment-origin resolver for route `head: () => ...`
// callbacks and other code that may execute on either side.
//   - Client: window.location.origin (we're AT the deployment, origin
//     matches by definition).
//   - Server (Worker): read the per-env mapping from @week0/utils/origin
//     by pulling the ENVIRONMENT binding off `cloudflare:workers`.
//
// The `cloudflare:workers` virtual is only resolved in the SSR build
// by @cloudflare/vite-plugin; the client bundle tree-shakes the import
// because the `typeof window !== "undefined"` check short-circuits
// before we touch `env`. Using the import statically (rather than a
// dynamic import() to keep the function sync) relies on the plugin
// providing an empty/stub resolution for client builds. If that stops
// being true, switch to a per-build conditional entry.

import { env } from "cloudflare:workers";
import { getUrlOrigin } from "@week0/utils/origin";

export function currentOrigin(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return getUrlOrigin(env as unknown as { ENVIRONMENT?: string });
}
