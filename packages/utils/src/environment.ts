// Canonical environment discriminator. `ENVIRONMENT` lives on the Workers
// `Bindings` and is set by wrangler.jsonc per env: `development` at the
// top-level block (local dev via miniflare), `preview` at `env.preview`,
// `production` at `env.production`.
//
// The "Alpha" word users see in the TopBar badge is a product-version
// label, not an environment identifier - it comes from the paraglide
// message `env_badge_production`, so renaming the env here doesn't
// change what's on screen.

export type Environment = "development" | "preview" | "production";

const VALUES: readonly Environment[] = ["development", "preview", "production"];

export function getEnvironment(env: { ENVIRONMENT?: string }): Environment {
  const raw = env.ENVIRONMENT;
  if (raw && (VALUES as readonly string[]).includes(raw)) {
    return raw as Environment;
  }
  throw new Error(
    `ENVIRONMENT must be one of ${VALUES.join(", ")} but got ${JSON.stringify(raw)}`,
  );
}

export function isLocal(env: { ENVIRONMENT?: string }): boolean {
  return getEnvironment(env) === "development";
}
