// Shared site-level copy. These strings appear in SEO surfaces (sitemap,
// JSON-LD, Open Graph), the LLM index (/llms.txt), and the PWA manifest.
// Define them once here so edits don't require grepping four files.

export const SITE_NAME = "week0.dev";

export const SITE_TAGLINE = "Learn robotics in the browser.";

export const SITE_DESCRIPTION =
  "A free, open-source programming course for FIRST students, starting with Java and ending with Controls Theory. Every lesson is hand written and audio narrated with a live code replay so you can watch exactly how to program it.";

// Path (not absolute URL) — call sites resolve against the request origin.
export const SITE_LOGO_PATH = "/favicon.svg";

export const DISCORD_URL = "https://kennan.dev/lrd-discord";

export const GITHUB_URL = "https://github.com/week0-dev/week0.dev";
