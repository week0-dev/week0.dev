import { gsap } from "gsap";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";

export * from "gsap";
export { MotionPathPlugin };

// Plugins that reach for the DOM only register in a browser context.
// Importing them server-side is safe, but registerPlugin wires globals.
if (typeof window !== "undefined") {
  gsap.registerPlugin(MotionPathPlugin);
}
