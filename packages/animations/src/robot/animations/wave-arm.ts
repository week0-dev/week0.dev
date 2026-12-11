import type { KipAnimation } from "../AnimatedKip";

export interface WaveArmOptions {
  baseFrom?: number;
  baseTo?: number;
  jointFrom?: number;
  jointTo?: number;
  duration?: number;
  ease?: string;
}

export function waveArm(options: WaveArmOptions = {}): KipAnimation {
  const {
    baseFrom = 55,
    baseTo = 95,
    jointFrom = 110,
    jointTo = 40,
    duration = 1.1,
    ease = "sine.inOut",
  } = options;

  return ({ set, gsap }) => {
    const target = { base: baseFrom, joint: jointFrom };
    set("arm", { kind: "on", base: target.base, joint: target.joint });
    const tween = gsap.to(target, {
      base: baseTo,
      joint: jointTo,
      duration,
      ease,
      repeat: -1,
      yoyo: true,
      onUpdate: () => {
        set("arm", { kind: "on", base: target.base, joint: target.joint });
      },
    });
    return () => tween.kill();
  };
}
