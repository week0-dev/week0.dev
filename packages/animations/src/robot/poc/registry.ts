import type { KipDriverDescriptor } from "./descriptor";
import { sleepBreath } from "./animations/sleep-breath";
import { sleepZ } from "./animations/sleep-z";
import { waveArm } from "./animations/wave-arm";
import { tweenToPose } from "./animations/tween-to-pose";
import { hold } from "./animations/hold";
import { wakeFromSleep } from "./animations/wake-from-sleep";
import { sleepFromAwake } from "./animations/sleep-from-awake";
import { wakeOnHover } from "./animations/wake-on-hover";

// Central registry of every Kip driver. The /robots page catalog + the
// playground panel enumerate this.
export const kipDrivers = {
  // Ambient (looping, timeline-kind)
  sleepBreath,
  sleepZ,
  waveArm,

  // Pose-tween atoms
  tweenToPose,
  hold,

  // Compositions
  wakeFromSleep,
  sleepFromAwake,

  // Interactions
  wakeOnHover,
} as const satisfies Record<string, KipDriverDescriptor<any>>;

export type KipDriverName = keyof typeof kipDrivers;

export function listKipDrivers(): readonly KipDriverDescriptor<any>[] {
  return Object.values(kipDrivers) as readonly KipDriverDescriptor<any>[];
}
