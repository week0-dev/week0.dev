// Canonical deployment origin per environment. Callers use this for
// building absolute URLs that end up in serialized output: sitemap
// <loc>, OG image URLs, JSON-LD @id, llms.txt base URL, canonical
// <link rel="canonical">. The right answer is "the deployment this
// site is served under," not "whatever request-origin happened to
// land on us" - ngrok, preview-URL subdomains, or a reverse proxy
// would all put the wrong host into cached canonical URLs otherwise.

import { getEnvironment } from "./environment";

const ORIGINS = {
  development: "http://localhost:5173",
  preview: "https://preview.week0.dev",
  production: "https://week0.dev",
} as const;

export function getUrlOrigin(env: { ENVIRONMENT?: string }): string {
  return ORIGINS[getEnvironment(env)];
}
