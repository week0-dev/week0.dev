import { driver, materialize } from "../descriptor";
import { wakeFromSleep } from "./wake-from-sleep";
import { sleepFromAwake } from "./sleep-from-awake";

type Options = Record<string, never>;

// Hover interaction for Kip. Flips state.awake, fades the sleeping-z group,
// delegates the arm+eye wake/sleep motion to the wakeFromSleep /
// sleepFromAwake compositions, and tracks the mouse via face.gaze.
export const wakeOnHover = driver<Options>({
  id: "kip.wake-on-hover",
  name: "Wake on Hover",
  description:
    "Hover to wake (wakeFromSleep composition + gaze tracking). Mouse-leave eases back via sleepFromAwake.",
  category: "interaction",
  owns: ["arm", "face", "effects"],
  options: {},
  body: {
    kind: "imperative",
    create(_opts, controls) {
      const { state, set, gsap, root } = controls;
      const maybeSvg = root.querySelector<SVGSVGElement>("svg");
      if (!maybeSvg) return;
      const svg: SVGSVGElement = maybeSvg;
      // Hit-test the whole SVG rect, not just painted pixels.
      svg.style.pointerEvents = "all";

      const faceCenter = { x: 50, y: 55 };

      // Timelines for the active wake or sleep transition.
      let activeTween: gsap.core.Timeline | gsap.core.Tween | null = null;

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
        const cur = state.face as { kind: string; gaze?: number };
        if (cur.kind === "looking-close" || cur.kind === "looking-far") {
          set("face", { ...(cur as object), gaze } as never);
        }
      }

      function onEnter(e: MouseEvent) {
        set("awake", true);
        // The sleeping-z group fades out via the sleepZ driver reacting to
        // state.effects (which the wakeFromSleep composition clears).
        activeTween?.kill();
        const result = materialize(wakeFromSleep, undefined, controls);
        activeTween =
          result && typeof result !== "function"
            ? (result as gsap.core.Timeline | gsap.core.Tween)
            : null;
        updateGaze(e);
      }

      function onMove(e: MouseEvent) {
        if (!state.awake) return;
        updateGaze(e);
      }

      function onLeave() {
        activeTween?.kill();
        const result = materialize(sleepFromAwake, undefined, controls);
        if (!result || typeof result === "function") {
          activeTween = null;
          return;
        }
        const tl = result as gsap.core.Timeline;
        // The sleeping-z group fades back in via sleepZ reacting to the
        // effects change that sleepFromAwake writes at its final step.
        tl.eventCallback("onComplete", () => set("awake", false));
        activeTween = tl;
      }

      svg.addEventListener("mouseenter", onEnter);
      svg.addEventListener("mousemove", onMove);
      svg.addEventListener("mouseleave", onLeave);

      return () => {
        svg.removeEventListener("mouseenter", onEnter);
        svg.removeEventListener("mousemove", onMove);
        svg.removeEventListener("mouseleave", onLeave);
        activeTween?.kill();
      };
    },
  },
});
