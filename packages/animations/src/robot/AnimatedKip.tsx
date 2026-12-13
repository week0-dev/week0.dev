import { Kip, type KipArm, type KipProps } from "@week0/2d-visualizations";
import type {
  RobotDrive,
  RobotEffect,
  RobotFace,
} from "@week0/2d-visualizations";
import { onCleanup, onMount, type JSX } from "solid-js";
import { createStore, type SetStoreFunction } from "solid-js/store";
import { gsap } from "../index";
import { sleepZ } from "./animations/sleep-z";

export interface KipState {
  drive: RobotDrive;
  face: RobotFace;
  arm: KipArm;
  effects: readonly RobotEffect[];
  // Shared cooperative flag: when true, ambient sleep animations yield so
  // interactions (e.g. wakeOnHover) can own arm/face without conflict.
  awake: boolean;
}

export interface KipAnimationControls {
  state: KipState;
  set: SetStoreFunction<KipState>;
  gsap: typeof gsap;
  root: HTMLElement;
}

export type KipAnimation = (
  controls: KipAnimationControls,
) => void | (() => void);

export interface AnimatedKipProps extends KipProps {
  animations?: readonly KipAnimation[];
}

// TODO: this needs a refactor, see `poc`
export function AnimatedKip(props: AnimatedKipProps): JSX.Element {
  const [state, set] = createStore<KipState>({
    drive: props.drive,
    face: props.face,
    arm: props.arm,
    effects: props.effects ?? [],
    awake: false,
  });

  let root!: HTMLDivElement;

  onMount(() => {
    const disposers: Array<() => void> = [];
    const anims: KipAnimation[] = [...(props.animations ?? [])];
    // Any Kip with the sleeping effect gets the z-drift animation for free.
    if (state.effects.includes("sleeping")) anims.push(sleepZ());

    for (const animation of anims) {
      const dispose = animation({ state, set, gsap, root });
      if (dispose) disposers.push(dispose);
    }
    onCleanup(() => {
      for (const dispose of disposers) dispose();
    });
  });

  return (
    <div ref={root} style={{ display: "contents" }}>
      <Kip
        drive={state.drive}
        face={state.face}
        arm={state.arm}
        effects={state.effects}
        config={props.config}
        size={props.size}
        class={props.class}
      />
    </div>
  );
}
