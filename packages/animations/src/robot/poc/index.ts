// Experimental pose + driver + catalog system. Not used by the main app;
// AnimatedKip + KipAnimation (in ../) remain the simple canonical API.
// Explore here, promote when something graduates.

export { AnimationsCatalog } from "./CatalogPanel";

export {
  kipPoses,
  listKipPoses,
  type KipPose,
  type KipPoseDescriptor,
  type KipPoseName,
} from "./poses";

export {
  bind,
  driver,
  materialize,
  nearestWrap,
  type DriverCategory,
  type DriverSlot,
  type KipDriverDescriptor,
} from "./descriptor";

export { bound, parallel, sequence, type BoundStep } from "./compose";
export { kipDrivers, listKipDrivers, type KipDriverName } from "./registry";
export {
  resolveDefaults,
  type BooleanOption,
  type EnumOption,
  type GsapEaseOption,
  type NumberOption,
  type OptionSchema,
  type OptionSchemaEntry,
  type PoseParamsOption,
  type PoseRefOption,
  type StringOption,
} from "./schema";

export { sleepBreath } from "./animations/sleep-breath";
export { sleepZ } from "./animations/sleep-z";
export { waveArm } from "./animations/wave-arm";
export { tweenToPose } from "./animations/tween-to-pose";
export { hold } from "./animations/hold";
export { wakeFromSleep } from "./animations/wake-from-sleep";
export { sleepFromAwake } from "./animations/sleep-from-awake";
export { wakeOnHover } from "./animations/wake-on-hover";
