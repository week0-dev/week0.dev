import { armVariants, type KipArm } from "@week0/2d-visualizations";
import { createSignal, For, onCleanup, Show, type JSX } from "solid-js";
import { AnimatedKip } from "../AnimatedKip";
import { bind, type KipDriverDescriptor } from "./descriptor";
import {
  kipPoses,
  listKipPoses,
  type KipPose,
  type KipPoseDescriptor,
} from "./poses";
import { kipDrivers, listKipDrivers } from "./registry";
import type { OptionSchemaEntry } from "./schema";

// The default starter state most driver tiles play from: stowed asleep so the
// sleeping-z animation is visible and wake interactions have somewhere to go
// back to.
const STOWED_STARTER: KipPose = {
  arm: armVariants.stowed,
  face: { kind: "asleep" },
  effects: ["sleeping"],
};

// Driver-specific starter overrides when stowed asleep doesn't demonstrate
// the driver well (e.g., sleep-from-awake plays forward from the alert pose).
function starterFor(desc: KipDriverDescriptor<any>): KipPose {
  if (desc.id === "kip.sleep-from-awake") {
    return kipPoses.alert.build({ gaze: 0, variant: "close" });
  }
  if (desc.id === "kip.wave-arm") {
    return {
      arm: { kind: "on", base: 55, joint: 110 },
      face: { kind: "looking-close", gaze: 0 },
      effects: [],
    };
  }
  return STOWED_STARTER;
}

// Resolve a pose's params to their defaults, enough for a static tile preview.
function poseDefaults(desc: KipPoseDescriptor<any>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(desc.params)) {
    out[key] = (entry as OptionSchemaEntry).default;
  }
  return out;
}

function CATEGORY_LABEL(cat: KipDriverDescriptor["category"]): string {
  switch (cat) {
    case "ambient":
      return "Ambient";
    case "pose-tween":
      return "Pose tween";
    case "composition":
      return "Compositions";
    case "interaction":
      return "Interactions";
    case "scroll":
      return "Scroll";
    case "physics":
      return "Physics";
  }
}

export function AnimationsCatalog(): JSX.Element {
  return (
    <div class="flex h-full flex-col gap-6 overflow-y-auto p-4">
      <PoseSection />
      <DriverSection />
    </div>
  );
}

function PoseSection() {
  return (
    <section class="flex flex-col gap-3">
      <h2 class="text-foreground-muted text-sm uppercase tracking-wide">
        Poses
      </h2>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-4">
        <For each={listKipPoses()}>{(pose) => <PoseTile desc={pose} />}</For>
      </div>
    </section>
  );
}

function PoseTile(props: { desc: KipPoseDescriptor<any> }) {
  const pose = (): KipPose =>
    props.desc.build(poseDefaults(props.desc) as never);
  const armOrOff = (): KipArm => pose().arm ?? { kind: "off" };
  return (
    <div class="flex flex-col gap-1 rounded border border-background-offset p-2">
      <div style={{ width: "100%", "aspect-ratio": "1 / 1" }}>
        <AnimatedKip
          drive={{ kind: "fixed" }}
          face={pose().face ?? { kind: "none" }}
          arm={armOrOff()}
          effects={pose().effects}
          animations={
            pose().effects.includes("sleeping") ? [bind(kipDrivers.sleepZ)] : []
          }
        />
      </div>
      <div class="text-primary text-sm font-medium">{props.desc.name}</div>
      <div class="text-foreground-muted text-xs">{props.desc.description}</div>
    </div>
  );
}

function DriverSection() {
  const categories: KipDriverDescriptor["category"][] = [
    "ambient",
    "pose-tween",
    "composition",
    "interaction",
    "scroll",
    "physics",
  ];
  const groupByCategory = () => {
    const out = new Map<
      KipDriverDescriptor["category"],
      KipDriverDescriptor<any>[]
    >();
    for (const d of listKipDrivers()) {
      const arr = out.get(d.category) ?? [];
      arr.push(d);
      out.set(d.category, arr);
    }
    return out;
  };
  return (
    <section class="flex flex-col gap-4">
      <h2 class="text-foreground-muted text-sm uppercase tracking-wide">
        Drivers
      </h2>
      <For each={categories}>
        {(cat) => (
          <Show when={(groupByCategory().get(cat) ?? []).length > 0}>
            <div class="flex flex-col gap-2">
              <h3 class="text-foreground-subtle text-xs uppercase tracking-wide">
                {CATEGORY_LABEL(cat)}
              </h3>
              <div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-4">
                <For each={groupByCategory().get(cat) ?? []}>
                  {(d) => <DriverTile desc={d} />}
                </For>
              </div>
            </div>
          </Show>
        )}
      </For>
    </section>
  );
}

function DriverTile(props: { desc: KipDriverDescriptor<any> }) {
  const [epoch, setEpoch] = createSignal(0);
  const replay = () => setEpoch((e) => e + 1);
  // Auto-replay so one-shot compositions stay visible in the grid.
  const timer = window.setInterval(replay, 5000);
  onCleanup(() => clearInterval(timer));

  const starter = () => starterFor(props.desc);
  const animations = () => {
    const anims: KipDriverDescriptor<any>[] = [];
    // Include sleepZ so the Z visibility reacts to effects changes.
    if (props.desc.id !== kipDrivers.sleepZ.id) anims.push(kipDrivers.sleepZ);
    anims.push(props.desc);
    return anims.map((d) => bind(d));
  };

  return (
    <div class="flex flex-col gap-1 rounded border border-background-offset p-2">
      <div style={{ width: "100%", "aspect-ratio": "1 / 1" }}>
        <For each={[epoch()]}>
          {() => (
            <AnimatedKip
              drive={{ kind: "fixed" }}
              face={starter().face ?? { kind: "none" }}
              arm={starter().arm ?? { kind: "off" }}
              effects={starter().effects}
              animations={animations()}
            />
          )}
        </For>
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-primary text-sm font-medium">{props.desc.name}</span>
        <button
          type="button"
          class="text-xs text-foreground-muted hover:text-accent-primary"
          onClick={replay}
          title="Replay"
        >
          ↻
        </button>
      </div>
      <div class="text-foreground-muted text-xs">{props.desc.description}</div>
    </div>
  );
}
