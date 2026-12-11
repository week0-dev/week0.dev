import { createEffect } from "solid-js";
import { kipPoses } from "../poses";
import { driver } from "../descriptor";

type Options = Record<string, never>;

// Ambient breath: tiny yoyo around the stowed arm pose. Yields to anything
// that flips state.awake (wakeOnHover + friends) by pausing its tween.
// Restart-on-wake-down ensures the breath always begins from the stowed
// resting pose rather than a stale mid-cycle target.
export const sleepBreath = driver<Options>({
  id: "kip.sleep-breath",
  name: "Sleep Breath",
  description: "Gentle yoyo around the stowed arm pose while Kip sleeps.",
  category: "ambient",
  owns: ["arm"],
  options: {},
  body: {
    kind: "timeline",
    create(_opts, { state, set, gsap }) {
      const stowed = kipPoses.stowed.build({}).arm;
      if (!stowed || stowed.kind !== "on") return gsap.timeline();
      const baseFrom = stowed.base;
      const baseTo = stowed.base + 10;
      const jointFrom = stowed.joint;
      const jointTo = stowed.joint - 5;

      const target = { base: baseFrom, joint: jointFrom };
      set("arm", { kind: "on", base: target.base, joint: target.joint });

      const tween = gsap.to(target, {
        base: baseTo,
        joint: jointTo,
        duration: 2,
        ease: "sine.inOut",
        repeat: -1,
        yoyo: true,
        onUpdate: () => {
          if (state.awake) return;
          set("arm", { kind: "on", base: target.base, joint: target.joint });
        },
      });

      createEffect(() => {
        if (state.awake) tween.pause();
        else tween.restart();
      });

      return tween;
    },
  },
});
