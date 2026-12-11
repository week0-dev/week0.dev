import { createEffect } from "solid-js";
import type { KipAnimation } from "../AnimatedKip";

export interface SwerveSleepAngles {
  topLeft: number;
  topRight: number;
  bottomLeft: number;
  bottomRight: number;
}

export interface SwerveSleepOptions {
  /** Wheel angles while asleep. Defaults to a gentle inward X-pattern. */
  sleepAngles?: SwerveSleepAngles;
  /** Wheel angles while awake. Defaults to straight forward (all zero). */
  awakeAngles?: SwerveSleepAngles;
  /** Seconds to settle back into the sleep stance when going asleep. */
  sleepDuration?: number;
  /** Seconds to snap the wheels to the awake stance. Keep short — this is a "snap". */
  wakeDuration?: number;
  /** Seconds between bottom-right wiggles while asleep. */
  wiggleInterval?: number;
  /** Degrees the bottom-right wheel swings during a wiggle. */
  wiggleAmount?: number;
}

const DEFAULT_SLEEP_ANGLES: SwerveSleepAngles = {
  topLeft: 30,
  topRight: -30,
  bottomLeft: -30,
  bottomRight: 30,
};

const ZERO_ANGLES: SwerveSleepAngles = {
  topLeft: 0,
  topRight: 0,
  bottomLeft: 0,
  bottomRight: 0,
};

export function swerveSleep(options: SwerveSleepOptions = {}): KipAnimation {
  const sleepAngles = options.sleepAngles ?? DEFAULT_SLEEP_ANGLES;
  const awakeAngles = options.awakeAngles ?? ZERO_ANGLES;
  const sleepDuration = options.sleepDuration ?? 2.4;
  const wakeDuration = options.wakeDuration ?? 0.18;
  const wiggleInterval = options.wiggleInterval ?? 20;
  const wiggleAmount = options.wiggleAmount ?? 25;

  return ({ state, set, gsap }) => {
    const target: SwerveSleepAngles = { ...sleepAngles };
    set("drive", { kind: "swerve", ...target });

    const writeDrive = () => set("drive", { kind: "swerve", ...target });

    let settleTween: ReturnType<typeof gsap.to> | null = null;
    let wakeTween: ReturnType<typeof gsap.to> | null = null;
    let wiggleTl: ReturnType<typeof gsap.timeline> | null = null;
    let prevAwake = false;

    function startWiggle() {
      wiggleTl?.kill();
      const tl = gsap.timeline({
        repeat: -1,
        repeatDelay: wiggleInterval,
        delay: wiggleInterval,
      });
      tl.to(target, {
        bottomRight: sleepAngles.bottomRight + wiggleAmount,
        duration: 0.35,
        ease: "sine.out",
        onUpdate: writeDrive,
      });
      tl.to(target, {
        bottomRight: sleepAngles.bottomRight,
        duration: 0.45,
        ease: "sine.in",
        onUpdate: writeDrive,
      });
      wiggleTl = tl;
    }

    createEffect(() => {
      const awake = state.awake;
      settleTween?.kill();
      wakeTween?.kill();
      wiggleTl?.kill();
      settleTween = null;
      wakeTween = null;
      wiggleTl = null;

      if (awake) {
        wakeTween = gsap.to(target, {
          ...awakeAngles,
          duration: wakeDuration,
          ease: "power2.out",
          onUpdate: writeDrive,
          onComplete: () => {
            wakeTween = null;
          },
        });
      } else if (prevAwake) {
        settleTween = gsap.to(target, {
          ...sleepAngles,
          duration: sleepDuration,
          ease: "sine.inOut",
          onUpdate: writeDrive,
          onComplete: () => {
            settleTween = null;
            startWiggle();
          },
        });
      } else {
        startWiggle();
      }

      prevAwake = awake;
    });

    return () => {
      settleTween?.kill();
      wakeTween?.kill();
      wiggleTl?.kill();
    };
  };
}
