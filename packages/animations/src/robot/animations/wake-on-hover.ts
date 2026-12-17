import { armVariants } from "@week0/2d-visualizations";
import type { KipAnimation } from "../AnimatedKip";

export interface WakeOnHoverOptions {
  /** Arm pose when awake. Defaults to straight up. */
  wakeArm?: { base: number; joint: number };
  /** Spring duration for wake, seconds. */
  wakeDuration?: number;
  /** Ease-back duration for sleep, seconds. */
  sleepDuration?: number;
  /** Face center in Kip's SVG coordinates (viewBox -75 -75 250 250). */
  faceCenter?: { x: number; y: number };
  /** How the SVG hit-tests pointer events.
   *  - "all" (default): whole SVG rect, including transparent padding - easier to hover.
   *  - "visiblePainted": only painted pixels - lets clicks pass through transparent overflow. */
  hitArea?: "all" | "visiblePainted";
}

// Pick the equivalent target angle that's reached via the shortest rotation.
function nearestWrap(from: number, to: number): number {
  const delta = ((((to - from) % 360) + 540) % 360) - 180;
  return from + delta;
}

export function wakeOnHover(options: WakeOnHoverOptions = {}): KipAnimation {
  const wakeArm = options.wakeArm ?? { base: 0, joint: 0 };
  const wakeDuration = options.wakeDuration ?? 0.5;
  const sleepDuration = options.sleepDuration ?? 2.4;
  const faceCenter = options.faceCenter ?? { x: 50, y: 55 };

  return ({ state, set, gsap, root }) => {
    const maybeSvg = root.querySelector<SVGSVGElement>("svg");
    if (!maybeSvg) return;
    const svg: SVGSVGElement = maybeSvg;
    svg.style.pointerEvents = options.hitArea ?? "all";

    const zGroup = root.querySelector<SVGGElement>('[data-effect="sleeping"]');

    const sleepArm =
      state.arm.kind === "on"
        ? { base: state.arm.base, joint: state.arm.joint }
        : { base: armVariants.stowed.base, joint: armVariants.stowed.joint };

    const armTarget = { base: sleepArm.base, joint: sleepArm.joint };
    let armTween: ReturnType<typeof gsap.to> | null = null;

    function writeArm() {
      set("arm", { kind: "on", base: armTarget.base, joint: armTarget.joint });
    }

    function clientToSvg(e: MouseEvent): DOMPoint | null {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      return pt.matrixTransform(ctm.inverse());
    }

    function updateGaze(e: MouseEvent) {
      const local = clientToSvg(e);
      if (!local) return;
      const dx = local.x - faceCenter.x;
      const dy = local.y - faceCenter.y;
      const gaze = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
      set("face", { kind: "looking-close", gaze });
    }

    function onEnter(e: MouseEvent) {
      set("awake", true);
      if (zGroup) {
        gsap.to(zGroup, { opacity: 0, duration: 0.3, overwrite: true });
      }
      armTween?.kill();
      armTween = gsap.to(armTarget, {
        base: nearestWrap(armTarget.base, wakeArm.base),
        joint: nearestWrap(armTarget.joint, wakeArm.joint),
        duration: wakeDuration,
        ease: "back.out(2)",
        onUpdate: writeArm,
      });
      updateGaze(e);
    }

    function onMove(e: MouseEvent) {
      if (!state.awake) return;
      updateGaze(e);
    }

    function onLeave() {
      // Let the arm settle all the way down first - face stays alert while the
      // arm travels, then eyes close and the z's fade back in.
      armTween?.kill();
      armTween = gsap.to(armTarget, {
        base: nearestWrap(armTarget.base, sleepArm.base),
        joint: nearestWrap(armTarget.joint, sleepArm.joint),
        duration: sleepDuration,
        ease: "sine.inOut",
        onUpdate: writeArm,
        onComplete: () => {
          set("face", { kind: "asleep" });
          if (zGroup) {
            gsap.to(zGroup, { opacity: 1, duration: 0.5, overwrite: true });
          }
          set("awake", false);
        },
      });
    }

    svg.addEventListener("mouseenter", onEnter);
    svg.addEventListener("mousemove", onMove);
    svg.addEventListener("mouseleave", onLeave);

    return () => {
      svg.removeEventListener("mouseenter", onEnter);
      svg.removeEventListener("mousemove", onMove);
      svg.removeEventListener("mouseleave", onLeave);
      armTween?.kill();
    };
  };
}
