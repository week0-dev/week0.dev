// Root export surface - browser-safe. Node-side CLI commands use
// relative paths (`../r2.ts`) internally and don't route through this
// file.

export { type FsNode } from "./bundle-provider";
export { gunzip, parseTar, buildPreopenTree } from "./tar";
