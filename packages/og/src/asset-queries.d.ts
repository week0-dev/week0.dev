// `?week0-binary` is the base64-data-URL loader in
// web/vite-plugins/binary-inline.ts. Declared here so `@week0/og`'s
// standalone tsc still compiles.
declare module "*?week0-binary" {
  const src: string;
  export default src;
}

// `.wasm` imports resolve to a compiled `WebAssembly.Module` via the
// Cloudflare Vite plugin. Only reached from server-only code; static
// imports from the client bundle trigger Vite's "ESM integration for
// Wasm not supported" error.
declare module "*.wasm" {
  const mod: WebAssembly.Module;
  export default mod;
}
