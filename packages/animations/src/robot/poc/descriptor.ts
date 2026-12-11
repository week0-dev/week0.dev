import type { KipAnimation, KipAnimationControls } from "../AnimatedKip";
import { resolveDefaults, type OptionSchema } from "./schema";

export type DriverCategory =
  | "pose-tween" // gsap: tween state toward a resolved pose
  | "ambient" // gsap: continuous loop (breath, Z drift, wave)
  | "interaction" // imperative: pointer/keyboard-driven
  | "scroll" // imperative: scroll position → state
  | "physics" // imperative: owns state via physics tick
  | "composition"; // nested timeline of other drivers

export type DriverSlot = "arm" | "face" | "effects";

export interface KipDriverDescriptor<
  O extends Record<string, unknown> = Record<string, unknown>,
> {
  id: string;
  name: string;
  description: string;
  category: DriverCategory;
  // Which state slots this driver writes to. Recorded now; a future
  // arbitration layer will use this to pause competing drivers.
  owns: readonly DriverSlot[];
  options: OptionSchema;
  body:
    | {
        kind: "timeline";
        create(
          opts: O,
          controls: KipAnimationControls,
        ): gsap.core.Timeline | gsap.core.Tween;
      }
    | {
        kind: "imperative";
        create(opts: O, controls: KipAnimationControls): void | (() => void);
      };
}

// Shorthand that preserves the option generic.
export function driver<O extends Record<string, unknown>>(
  desc: KipDriverDescriptor<O>,
): KipDriverDescriptor<O> {
  return desc;
}

// Lift a descriptor into the current `KipAnimation` function shape that
// AnimatedKip's onMount loop already consumes.
export function bind<O extends Record<string, unknown>>(
  desc: KipDriverDescriptor<O>,
  overrides?: Partial<O>,
): KipAnimation {
  const resolved = resolveDefaults<O>(desc.options, overrides);
  return (controls) => {
    const result = desc.body.create(resolved, controls);
    if (desc.body.kind === "timeline") {
      const tl = result as gsap.core.Timeline;
      return () => tl.kill();
    }
    if (typeof result === "function") {
      return result as () => void;
    }
    return undefined;
  };
}

// Materialize a descriptor's body with resolved options, returning the raw
// gsap timeline/tween (for timeline-kind) or the imperative result. Used by
// drivers that want to compose with other descriptors programmatically (e.g.
// wakeOnHover spawning a wakeFromSleep timeline on mouseenter).
export function materialize<O extends Record<string, unknown>>(
  desc: KipDriverDescriptor<O>,
  overrides: Partial<O> | undefined,
  controls: KipAnimationControls,
): gsap.core.Timeline | gsap.core.Tween | void | (() => void) {
  const resolved = resolveDefaults<O>(desc.options, overrides);
  return desc.body.create(resolved, controls);
}

// Pick the equivalent target angle that's reached via the shortest rotation.
// Used by every pose tween that touches angles so 280° → 0° goes the short way.
export function nearestWrap(from: number, to: number): number {
  const delta = ((((to - from) % 360) + 540) % 360) - 180;
  return from + delta;
}
