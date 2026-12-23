// Thin accessor for the main-thread `BundleProvider` singleton. Reads
// the SSR-injected sessionStorage manifest on first use. Keep this file
// tiny - everything the app needs beyond "give me the provider" lives
// on the class itself.

import { BundleProvider } from "@week0/bundling/provider";

let singleton: BundleProvider | null = null;

/** Returns the lazy main-thread singleton. Constructed on first call so
 *  the sessionStorage read happens after the __root.tsx loader has
 *  injected `week0_bundles`, not at module-eval time (which can fire
 *  during SSR where sessionStorage doesn't exist). */
export function getBundleProvider(): BundleProvider {
  if (!singleton) {
    singleton = new BundleProvider({ kind: "sessionStorage" });
  }
  return singleton;
}
