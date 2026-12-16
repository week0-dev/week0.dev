// MDX files resolve to a Solid Component at build time via the MDX
// pipeline in `web/vite.config.ts`. tsc knows nothing about the pipeline;
// this ambient declaration shuts it up while Wave 5 formalizes a
// `content.loadStaticPage()` helper for the handful of routes that
// currently import `.mdx` files directly.
declare module "*.mdx" {
  import type { Component } from "solid-js";
  const Body: Component;
  export default Body;
}
