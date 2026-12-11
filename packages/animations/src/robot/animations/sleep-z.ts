import type { KipAnimation } from "../AnimatedKip";

export interface SleepZOptions {
  /** Total loop duration in seconds. */
  duration?: number;
  /** How far the Z drifts right, in Kip's SVG units. */
  xTravel?: number;
  /** How far the Z drifts up, in Kip's SVG units. */
  yTravel?: number;
  /** Gap between loops in seconds. */
  gap?: number;
}

export function sleepZ(options: SleepZOptions = {}): KipAnimation {
  const {
    duration = 2.2,
    xTravel = 12,
    yTravel = 14,
    gap = 0.3,
  } = options;

  return ({ root, gsap }) => {
    const z = root.querySelector<SVGTextElement>('[data-effect="sleeping-z"]');
    if (!z) return;

    const tl = gsap.timeline({ repeat: -1, repeatDelay: gap });
    tl.set(z, { x: 0, y: 0, opacity: 0 });
    tl.to(z, {
      opacity: 1,
      duration: duration * 0.25,
      ease: "sine.out",
    });
    tl.to(
      z,
      {
        x: xTravel,
        y: -yTravel,
        duration,
        ease: "sine.inOut",
      },
      0,
    );
    tl.to(
      z,
      {
        opacity: 0,
        duration: duration * 0.35,
        ease: "sine.in",
      },
      duration * 0.65,
    );

    return () => tl.kill();
  };
}
