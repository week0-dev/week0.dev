import { sequence, bound } from "../compose";
import { tweenToPose } from "./tween-to-pose";

// Awake → on-guard → stowed. Longer easing so the arm settles smoothly before
// the eyes close and the z's fade back in.
export const sleepFromAwake = sequence(
  {
    id: "kip.sleep-from-awake",
    name: "Sleep From Awake",
    description: "Alert → on-guard → stowed, eased slowly.",
  },
  bound(tweenToPose, { pose: "onGuard", duration: 0.6, ease: "sine.inOut" }),
  bound(tweenToPose, { pose: "stowed", duration: 1.0, ease: "sine.inOut" }),
);
