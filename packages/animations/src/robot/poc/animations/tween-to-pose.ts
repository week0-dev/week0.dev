import { kipPoses, type KipPose, type KipPoseName } from "../poses";
import { driver, nearestWrap } from "../descriptor";

type TweenToPoseOpts = {
  pose: string;
  poseParams: Record<string, unknown>;
  duration: number;
  ease: string;
};

// Atomic pose tween. Composes cleanly into gsap sequences: because the "from"
// values are snapshotted in `onStart` (not at descriptor-create time), chained
// pose tweens inside a sequence pick up the right starting state after the
// previous leg finishes.
export const tweenToPose = driver<TweenToPoseOpts>({
  id: "kip.tween-to-pose",
  name: "Tween to Pose",
  description: "Tween Kip's state toward a named pose target.",
  category: "pose-tween",
  owns: ["arm", "face", "effects"],
  options: {
    pose: { type: "poseRef", default: "onGuard" },
    poseParams: { type: "poseParams", default: {} },
    duration: { type: "number", default: 0.4, min: 0, max: 5, step: 0.05 },
    ease: { type: "gsapEase", default: "sine.inOut" },
  },
  body: {
    kind: "timeline",
    create(opts, { state, set, gsap }) {
      const poseDesc = kipPoses[opts.pose as KipPoseName];
      const tl = gsap.timeline();
      if (!poseDesc) return tl;
      const target: KipPose = poseDesc.build(opts.poseParams as never);

      // t=0: snap non-tweenable fields for this leg.
      tl.call(
        () => {
          set("effects", target.effects);
          if (target.face) {
            const cur = state.face as { kind: string };
            const tgt = target.face as { kind: string };
            if (cur.kind !== tgt.kind) set("face", target.face);
          }
          if (
            target.arm &&
            (target.arm.kind === "off" || state.arm.kind === "off")
          ) {
            set("arm", target.arm);
          }
        },
        [],
        0,
      );

      // Arm angle tween (both sides "on" required).
      if (target.arm?.kind === "on") {
        const toArm = target.arm;
        const armTarget = { base: 0, joint: 0 };
        tl.to(
          armTarget,
          {
            base: 0,
            joint: 0,
            duration: opts.duration,
            ease: opts.ease,
            immediateRender: false,
            onStart: function (this: gsap.core.Tween) {
              if (state.arm.kind !== "on") return;
              armTarget.base = state.arm.base;
              armTarget.joint = state.arm.joint;
              this.vars.base = nearestWrap(armTarget.base, toArm.base);
              this.vars.joint = nearestWrap(armTarget.joint, toArm.joint);
              this.invalidate();
            },
            onUpdate: () => {
              set("arm", {
                kind: "on",
                base: armTarget.base,
                joint: armTarget.joint,
              });
            },
          },
          0,
        );
      }

      // Face gaze tween when both faces have numeric gaze.
      if (target.face) {
        const tgt = target.face as { kind: string; gaze?: number };
        if (typeof tgt.gaze === "number") {
          const faceTarget = { gaze: 0 };
          tl.to(
            faceTarget,
            {
              gaze: 0,
              duration: opts.duration,
              ease: opts.ease,
              immediateRender: false,
              onStart: function (this: gsap.core.Tween) {
                const cur = state.face as { kind: string; gaze?: number };
                if (cur.kind !== tgt.kind || typeof cur.gaze !== "number")
                  return;
                faceTarget.gaze = cur.gaze;
                this.vars.gaze = nearestWrap(cur.gaze, tgt.gaze!);
                this.invalidate();
              },
              onUpdate: () => {
                set("face", {
                  ...(target.face as object),
                  gaze: faceTarget.gaze,
                } as never);
              },
            },
            0,
          );
        }
      }

      // Final snap so the end state is exactly the resolved pose.
      tl.call(
        () => {
          if (target.arm) set("arm", target.arm);
          if (target.face) set("face", target.face);
          set("effects", target.effects);
        },
        [],
        opts.duration,
      );

      return tl;
    },
  },
});
