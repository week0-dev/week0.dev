import { createSignal, onMount, Show, type JSX } from "solid-js";
import { Dynamic } from "solid-js/web";
import { Kip, armVariants } from "@week0/2d-visualizations";

type AnimationsModule = typeof import("@week0/animations/robot");

const SLEEP_DRIVE = {
  kind: "swerve" as const,
  topLeft: 30,
  topRight: -30,
  bottomLeft: -30,
  bottomRight: 30,
};

const SLEEP_FACE = { kind: "asleep" as const };
const SLEEP_EFFECTS = ["sleeping"] as const;

export function LazySleepingAnimation(): JSX.Element {
  const [anims, setAnims] = createSignal<AnimationsModule | undefined>();

  onMount(() => {
    const load = () => {
      void import("@week0/animations/robot").then(setAnims);
    };
    const ric = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: object) => void;
      }
    ).requestIdleCallback;
    if (ric) ric(load, { timeout: 2000 });
    else window.setTimeout(load, 0);
  });

  return (
    <Show
      when={anims()}
      fallback={
        <Kip
          drive={SLEEP_DRIVE}
          face={SLEEP_FACE}
          arm={armVariants.stowed}
          effects={SLEEP_EFFECTS}
        />
      }
    >
      {(mod) => (
        <Dynamic
          component={mod().AnimatedKip}
          drive={SLEEP_DRIVE}
          face={SLEEP_FACE}
          arm={armVariants.stowed}
          effects={SLEEP_EFFECTS}
          animations={[
            mod().kipSleep(),
            mod().swerveSleep(),
            mod().wakeOnHover(),
          ]}
        />
      )}
    </Show>
  );
}
