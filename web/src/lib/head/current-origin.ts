// Universal deployment-origin resolver for route `head: () => ...`
// callbacks and other code that may execute on either side.
//   - Client: window.location.origin (we're AT the deployment, origin
//     matches by definition).
//   - Server (Worker): read the per-env mapping from @week0/utils/origin
//     by pulling the ENVIRONMENT binding off `cloudflare:workers`.
//
// `cloudflare:workers` only resolves in the SSR build. createIsomorphicFn
// makes the Start compiler drop the server branch, and the import with it,
// from the client bundle. A plain `typeof window` check doesn't: Rollup
// resolves imports before it tree-shakes.

import { createIsomorphicFn } from "@tanstack/solid-start";
import { env } from "cloudflare:workers";
import { getUrlOrigin } from "@week0/utils/origin";

export const currentOrigin = createIsomorphicFn()
  .server((): string =>
    getUrlOrigin(env as unknown as { ENVIRONMENT?: string }),
  )
  .client((): string => window.location.origin);
