// Type-level metadata for the `models` bundle kind. The actual `.glb`
// bytes aren't imported here — they're fetched at runtime via the
// bundler's `/api/bundles/models/<sha>/<file>` route.
//
// This union is the whitelist the browser-side `createModelResolver`
// uses to type-check `models.url(<filename>)` so a typo in a lesson or
// dev route fails at the type system rather than at runtime with a 404.
//
// Keep in sync with the `.glb` outputs of `generate.py`.

export type ModelFilename = "Shared.glb";

export const MODEL_FILENAMES: readonly ModelFilename[] = ["Shared.glb"];
