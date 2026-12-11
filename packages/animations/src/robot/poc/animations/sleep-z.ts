import { createEffect } from "solid-js";
import { driver } from "../descriptor";

type Options = {
  duration: number;
  xTravel: number;
  yTravel: number;
  gap: number;
};

// Drift a single Z up-right from a hidden text node in the Kip SVG, with the
// outer <g data-effect="sleeping"> opacity tied to whether state.effects
// still includes "sleeping". Fades the group in/out when effects toggles so
// wake/sleep transitions get a clean visibility change without remounting.
export const sleepZ = driver<Options>({
  id: "kip.sleep-z",
  name: "Sleep Z",
  description: "Single Z drifting up and fading, visible when sleeping.",
  category: "ambient",
  owns: ["effects"],
  options: {
    duration: { type: "number", default: 2.2, min: 0.2, max: 6, step: 0.1 },
    xTravel: { type: "number", default: 12, min: 0, max: 60, step: 1 },
    yTravel: { type: "number", default: 14, min: 0, max: 60, step: 1 },
    gap: { type: "number", default: 0.3, min: 0, max: 3, step: 0.05 },
  },
  body: {
    kind: "timeline",
    create(opts, { state, gsap, root }) {
      const tl = gsap.timeline({ repeat: -1, repeatDelay: opts.gap });
      const z = root.querySelector<SVGTextElement>(
        '[data-effect="sleeping-z"]',
      );
      const zGroup = root.querySelector<SVGGElement>(
        '[data-effect="sleeping"]',
      );
      if (!z) return tl;

      tl.set(z, { x: 0, y: 0, opacity: 0 });
      tl.to(z, {
        opacity: 1,
        duration: opts.duration * 0.25,
        ease: "sine.out",
      });
      tl.to(
        z,
        {
          x: opts.xTravel,
          y: -opts.yTravel,
          duration: opts.duration,
          ease: "sine.inOut",
        },
        0,
      );
      tl.to(
        z,
        {
          opacity: 0,
          duration: opts.duration * 0.35,
          ease: "sine.in",
        },
        opts.duration * 0.65,
      );

      // Snap group opacity to match initial state (avoid hydration flash).
      if (zGroup) {
        gsap.set(zGroup, {
          opacity: state.effects.includes("sleeping") ? 1 : 0,
        });
      }

      createEffect(() => {
        const sleeping = state.effects.includes("sleeping");
        if (zGroup) {
          gsap.to(zGroup, {
            opacity: sleeping ? 1 : 0,
            duration: 0.3,
            overwrite: "auto",
          });
        }
        if (sleeping) tl.restart();
        else tl.pause();
      });

      return tl;
    },
  },
});
