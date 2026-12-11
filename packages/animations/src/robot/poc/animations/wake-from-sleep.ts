import { sequence, bound } from "../compose";
import { hold } from "./hold";
import { tweenToPose } from "./tween-to-pose";

// Stowed → on-guard (pause) → alert raise. The on-guard midpoint lives as a
// real pose in the registry so the three segments are reusable + inspectable
// individually in the animations catalog.
export const wakeFromSleep = sequence(
  {
    id: "kip.wake-from-sleep",
    name: "Wake From Sleep",
    description: "Stowed → on-guard → arm straight up.",
  },
  bound(tweenToPose, { pose: "onGuard", duration: 0.25, ease: "sine.out" }),
  bound(hold, { duration: 0.15 }),
  bound(tweenToPose, { pose: "alert", duration: 0.35, ease: "back.out(2)" }),
);
