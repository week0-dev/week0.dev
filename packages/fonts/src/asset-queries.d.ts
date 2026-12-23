// `?week0-binary` is the base64-data-URL loader in
// web/vite-plugins/binary-inline.ts. Declared here so `@week0/fonts`'s
// standalone tsc still compiles.
declare module "*?week0-binary" {
  const src: string;
  export default src;
}

declare module "*?url" {
  const src: string;
  export default src;
}
