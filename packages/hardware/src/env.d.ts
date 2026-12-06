// Ambient declarations for bundler-handled side-effect imports pulled
// in transitively (e.g. `tippy.js/dist/tippy.css` via @learnrobotics/ui's
// HoverCard). TS doesn't know about CSS modules without this.
declare module "*.css";
declare module "tippy.js/dist/tippy.css";
