// Ambient declarations for bundler-handled side-effect imports used by
// components here. Keep these narrow — this is not a substitute for
// `vite/client` in consumers.

declare module "*.css";

declare module "*.png" {
  const src: string;
  export default src;
}

declare module "*.md?raw" {
  const content: string;
  export default content;
}

declare module "tippy.js/dist/tippy.css";
