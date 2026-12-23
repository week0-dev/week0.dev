import { armVariants } from "@week0/2d-visualizations";
import { createEffect } from "solid-js";
import type { KipAnimation } from "../AnimatedKip";

// TODO: the set abstraction here creates some kind of
// edge case where the arm interprets it's base as like being pointed straight up

export function kipSleep(): KipAnimation {
  const baseFrom = armVariants.stowed.base;
  const baseTo = armVariants.stowed.base + 10;
  const jointFrom = armVariants.stowed.joint;
  const jointTo = armVariants.stowed.joint - 5;

  return ({ state, set, gsap }) => {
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

    return () => tween.kill();
  };
}
