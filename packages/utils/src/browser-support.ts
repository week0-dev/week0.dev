// TODO(browser-support): nothing calls this yet. Follow-up work should
// wire isSupportedBrowser() into:
//   - a route-level alert on /playground and the lesson workbench
//     (routes that actually load the WASM worker in web/src/lib/providers.ts)
//   - optionally a dismissible site-wide banner
//   - the Run button, so unsupported browsers get a clear message instead
//     of a WASM instantiation crash
// Keep this as the single feature-detection source; don't inline
// `typeof WebAssembly.Suspending` elsewhere.

export function hasWasm(): boolean {
  return typeof WebAssembly === "object";
}

export function hasJspi(): boolean {
  if (typeof WebAssembly !== "object") return false;
  return (
    typeof (WebAssembly as { Suspending?: unknown }).Suspending === "function"
  );
}

export function isSupportedBrowser(): boolean {
  return hasWasm() && hasJspi();
}
