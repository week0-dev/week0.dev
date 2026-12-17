// Root export surface - browser-safe. The Node-side CLI helpers (R2
// client, credentials loader, file I/O) live under the `./r2` subpath
// to keep `node:fs` / `node:url` out of the browser bundle graph when
// a consumer imports from `@week0/bundling` to reach `BundleProvider`
// or the tar helpers.
//
// Node-side CLI commands use relative paths (`../r2.ts`) internally
// and don't route through this file.

export { R2_ACCOUNT_ID, R2_BUCKET, r2Endpoint, bundleKey } from "./key";
export {
  BundleProvider,
  type BundleManifestSource,
  type BundlePreopen,
  type FetchOpts,
  type FsNode,
} from "./bundle-provider";
export { gunzip, parseTar, buildPreopenTree, type TarFile } from "./tar";
