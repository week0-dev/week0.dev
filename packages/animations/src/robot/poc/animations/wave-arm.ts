import { driver } from "../descriptor";

type Options = {
  baseFrom: number;
  baseTo: number;
  jointFrom: number;
  jointTo: number;
  duration: number;
  ease: string;
};

// Ambient wave: yoyo between two arm poses. Writes arm every frame via
// onUpdate; takes arm ownership so callers shouldn't pair this with
// wakeOnHover without mediating state.awake.
export const waveArm = driver<Options>({
  id: "kip.wave-arm",
  name: "Wave Arm",
  description: "Yoyo tween between two arm angles.",
  category: "ambient",
  owns: ["arm"],
  options: {
    baseFrom: { type: "number", default: 55, min: 0, max: 360, step: 5 },
    baseTo: { type: "number", default: 95, min: 0, max: 360, step: 5 },
    jointFrom: { type: "number", default: 110, min: 0, max: 360, step: 5 },
    jointTo: { type: "number", default: 40, min: 0, max: 360, step: 5 },
    duration: { type: "number", default: 1.1, min: 0.1, max: 5, step: 0.05 },
    ease: { type: "gsapEase", default: "sine.inOut" },
  },
  body: {
    kind: "timeline",
    create(opts, { set, gsap }) {
      const target = { base: opts.baseFrom, joint: opts.jointFrom };
      set("arm", { kind: "on", base: target.base, joint: target.joint });
      return gsap.to(target, {
        base: opts.baseTo,
        joint: opts.jointTo,
        duration: opts.duration,
        ease: opts.ease,
        repeat: -1,
        yoyo: true,
        onUpdate: () => {
          set("arm", { kind: "on", base: target.base, joint: target.joint });
        },
      });
    },
  },
});
