// Pure data shape the headless `BundlesPanel` renders. The app side
// (web/) is responsible for assembling the inventory - calling KV for
// current channel shas, listing miniflare R2 for local objects, and
// (optionally) hitting the real R2 REST API for remote objects.
//
// Keeping the panel headless means `packages/bundling` doesn't need to
// know about the app's env plumbing, server-fn conventions, or AWS
// credentials; it's pure props-in / JSX-out.

import type { BundleKind } from "@week0/kv/keys";

export type BundleObject = {
  sha: string;
  filename: string;
  size: number;
  lastModified: string | undefined;
};

export type BundleChannelShas = {
  preview: string | null;
  prod: string | null;
  /** Current sha in the miniflare KV store, when the panel is being
   *  served from `pnpm dev`. `undefined` when running against the real
   *  CF env (no separate "local" channel there). */
  local?: string | null;
};

export type BundleKindInventory = {
  kind: BundleKind;
  humanName: string;
  humanDescription: string;
  shas: BundleChannelShas;
  /** Objects present in miniflare R2 (local dev only). `undefined` in
   *  production. */
  localObjects?: BundleObject[];
  /** Objects present in real R2 under `<kind>/`. `undefined` if the
   *  REST client wasn't configured (no credentials in `.dev.vars`). */
  remoteObjects?: BundleObject[];
  localError?: string;
  remoteError?: string;
};

export type BundleInventory = {
  kinds: BundleKindInventory[];
  /** True when the panel is being served from miniflare dev; the panel
   *  uses this to decide whether to render the "Local" column. */
  isLocal: boolean;
  /** Error from the KV REST call that resolves the preview + prod
   *  channel shas (e.g. missing CLOUDFLARE_API_TOKEN). When set, the
   *  Preview / Prod pills fall back to `null` across every kind. */
  remoteKvError?: string;
};
