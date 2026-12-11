import { driver } from "../descriptor";

// Empty-duration tween used to add a pause inside a sequence.
export const hold = driver<{ duration: number }>({
  id: "kip.hold",
  name: "Hold",
  description: "Pause for a duration without touching state.",
  category: "composition",
  owns: [],
  options: {
    duration: { type: "number", default: 0.15, min: 0, max: 5, step: 0.05 },
  },
  body: {
    kind: "timeline",
    create(opts, { gsap }) {
      return gsap.to({}, { duration: opts.duration });
    },
  },
});
