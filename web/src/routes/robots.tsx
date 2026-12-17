import { createFileRoute } from "@tanstack/solid-router";
import { createMemo, createSignal, For, Show, type JSX } from "solid-js";
import {
  armVariants,
  driveVariants,
  faceVariants,
  gazeDirections,
  GUS_DEFAULT_CONFIG,
  Gus,
  KIP_DEFAULT_CONFIG,
  Kip,
  pusherVariants,
  type ArmVariantName,
  type DriveVariantName,
  type FaceVariantName,
  type GazeDirectionName,
  type GusConfig,
  type GusPusher,
  type KipArm,
  type KipConfig,
  type PusherVariantName,
  type RobotDrive,
  type RobotEffect,
  type RobotFace,
} from "@week0/2d-visualizations";
import {
  split,
  stack,
  Workbench,
  type PanelLayout,
  type PanelRegistry,
} from "@week0/workbench";
import { downloadBlob } from "@week0/utils";
import { TopBar } from "~/components/TopBar/TopBar";

export const Route = createFileRoute("/robots")({
  component: RobotsPage,
});

const ALL_EFFECTS: readonly RobotEffect[] = ["sleeping"];
type RobotName = "kip" | "gus";

function matchingVariantName<T>(
  current: T,
  variants: Record<string, T>,
): string {
  const currentJson = JSON.stringify(current);
  for (const [name, variant] of Object.entries(variants)) {
    if (JSON.stringify(variant) === currentJson) return name;
  }
  return "custom";
}

interface ConfigField<C> {
  key: keyof C;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SHARED_CONFIG_GROUPS: {
  title: string;
  fields: ConfigField<KipConfig & GusConfig>[];
}[] = [
  {
    title: "Body",
    fields: [
      { key: "bodyWidth", label: "width", min: 0, max: 270, step: 1 },
      { key: "bodyHeight", label: "height", min: 0, max: 270, step: 1 },
      { key: "bodyRadius", label: "corner radius", min: 0, max: 60, step: 0.5 },
      {
        key: "bumperWidth",
        label: "bumper width",
        min: 0,
        max: 20,
        step: 0.25,
      },
    ],
  },
  {
    title: "Wheels",
    fields: [
      { key: "wheelWidth", label: "width", min: 0, max: 45, step: 0.5 },
      { key: "wheelHeight", label: "height", min: 0, max: 90, step: 0.5 },
      {
        key: "wheelCornerRadius",
        label: "corner radius",
        min: 0,
        max: 15,
        step: 0.25,
      },
      { key: "wheelInset", label: "fixed inset", min: 0, max: 60, step: 0.5 },
      {
        key: "swerveWheelInset",
        label: "swerve inset",
        min: 0,
        max: 75,
        step: 0.5,
      },
    ],
  },
  {
    title: "Face lines",
    fields: [
      { key: "faceStrokeWidth", label: "face", min: 0, max: 15, step: 0.25 },
      {
        key: "eyeStrokeWidth",
        label: "eye outline",
        min: 0,
        max: 10,
        step: 0.1,
      },
    ],
  },
  {
    title: "Eyes",
    fields: [
      { key: "eyeSpacing", label: "spacing", min: 0, max: 120, step: 0.5 },
      {
        key: "eyeOffsetY",
        label: "Δy (from center)",
        min: -90,
        max: 90,
        step: 0.5,
      },
      { key: "eyeRadius", label: "eye radius", min: 0, max: 30, step: 0.1 },
      {
        key: "archedLidWidth",
        label: "arched lid width",
        min: 0,
        max: 30,
        step: 0.1,
      },
      {
        key: "archedLidArch",
        label: "arched lid arch",
        min: 0,
        max: 30,
        step: 0.1,
      },
      {
        key: "pupilRadiusClose",
        label: "pupil r (close)",
        min: 0,
        max: 15,
        step: 0.1,
      },
      {
        key: "pupilOffsetClose",
        label: "pupil offset (close)",
        min: 0,
        max: 15,
        step: 0.1,
      },
      {
        key: "pupilRadiusFar",
        label: "pupil r (far)",
        min: 0,
        max: 15,
        step: 0.1,
      },
      {
        key: "pupilOffsetFar",
        label: "pupil offset (far)",
        min: 0,
        max: 15,
        step: 0.1,
      },
    ],
  },
];

const KIP_ARM_FIELDS: ConfigField<KipConfig>[] = [
  { key: "armStrokeWidth", label: "arm links", min: 0, max: 25, step: 0.25 },
  {
    key: "armGripperStrokeWidth",
    label: "gripper prongs",
    min: 0,
    max: 12,
    step: 0.25,
  },
  {
    key: "shoulderOffsetX",
    label: "shoulder Δx (from center)",
    min: -90,
    max: 90,
    step: 1,
  },
  {
    key: "shoulderOffsetY",
    label: "shoulder Δy (from center)",
    min: -120,
    max: 120,
    step: 1,
  },
  { key: "armLinkLength", label: "link length", min: 0, max: 120, step: 0.5 },
  { key: "armJointRadius", label: "joint radius", min: 0, max: 20, step: 0.25 },
  {
    key: "armJointInnerRadius",
    label: "joint inner radius",
    min: 0,
    max: 10,
    step: 0.1,
  },
  {
    key: "armGripperLength",
    label: "gripper length",
    min: 0,
    max: 45,
    step: 0.5,
  },
  {
    key: "armGripperSpread",
    label: "gripper spread",
    min: 0,
    max: 25,
    step: 0.25,
  },
  {
    key: "armShadowOffset",
    label: "shadow offset",
    min: -15,
    max: 30,
    step: 0.25,
  },
  {
    key: "armShadowOpacity",
    label: "shadow opacity",
    min: 0,
    max: 1,
    step: 0.05,
  },
];

const GUS_PUSHER_FIELDS: ConfigField<GusConfig>[] = [
  { key: "pusherOffsetX", label: "shift x", min: -90, max: 90, step: 0.5 },
  { key: "pusherOffsetY", label: "shift y", min: -90, max: 90, step: 0.5 },
  { key: "prongLeftX", label: "left prong x", min: 0, max: 100, step: 0.5 },
  { key: "prongRightX", label: "right prong x", min: 0, max: 100, step: 0.5 },
  { key: "prongY", label: "prongs y", min: -50, max: 100, step: 0.5 },
  { key: "prongWidth", label: "prong width", min: 0, max: 20, step: 0.1 },
  { key: "prongHeight", label: "prong height", min: 0, max: 80, step: 0.5 },
  {
    key: "curveStrokeWidth",
    label: "pusher curve",
    min: 0,
    max: 45,
    step: 0.25,
  },
  { key: "curveLeftX", label: "curve left x", min: 0, max: 100, step: 0.5 },
  { key: "curveLeftY", label: "curve left y", min: -50, max: 100, step: 0.5 },
  { key: "curveRightX", label: "curve right x", min: 0, max: 100, step: 0.5 },
  { key: "curveRightY", label: "curve right y", min: -50, max: 100, step: 0.5 },
  {
    key: "curveControlLeftX",
    label: "control left x",
    min: 0,
    max: 100,
    step: 0.5,
  },
  {
    key: "curveControlLeftY",
    label: "control left y",
    min: -50,
    max: 100,
    step: 0.5,
  },
  {
    key: "curveControlRightX",
    label: "control right x",
    min: 0,
    max: 100,
    step: 0.5,
  },
  {
    key: "curveControlRightY",
    label: "control right y",
    min: -50,
    max: 100,
    step: 0.5,
  },
];

function RobotsPage() {
  const [robot, setRobot] = createSignal<RobotName>("kip");

  // Shared state - persists when switching robots.
  const [drive, setDrive] = createSignal<RobotDrive>(driveVariants.fixed);
  const [face, setFace] = createSignal<RobotFace>(faceVariants.satisfied);
  const [effects, setEffects] = createSignal<readonly RobotEffect[]>([]);

  // Per-robot state.
  const [kipConfig, setKipConfig] = createSignal<KipConfig>({
    ...KIP_DEFAULT_CONFIG,
  });
  const [kipArm, setKipArm] = createSignal<KipArm>(armVariants.bentUpRight);
  const [gusConfig, setGusConfig] = createSignal<GusConfig>({
    ...GUS_DEFAULT_CONFIG,
  });
  const [gusPusher, setGusPusher] = createSignal<GusPusher>(
    pusherVariants.pusher,
  );

  const [exportOpen, setExportOpen] = createSignal(false);
  const [copied, setCopied] = createSignal(false);
  const [translate, setTranslate] = createSignal({ x: 0, y: 0 });
  const [scale, setScale] = createSignal(1);
  let svgContainer: HTMLDivElement | undefined;
  let dragStart: { px: number; py: number; tx: number; ty: number } | null =
    null;

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.0015);
    setScale((s) => Math.min(10, Math.max(0.1, s * factor)));
  };

  const onDragStart = (e: PointerEvent) => {
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const t = translate();
    dragStart = { px: e.clientX, py: e.clientY, tx: t.x, ty: t.y };
  };

  const onDragMove = (e: PointerEvent) => {
    if (!dragStart) return;
    setTranslate({
      x: dragStart.tx + (e.clientX - dragStart.px),
      y: dragStart.ty + (e.clientY - dragStart.py),
    });
  };

  const onDragEnd = (e: PointerEvent) => {
    dragStart = null;
    const target = e.currentTarget as HTMLElement;
    if (target.hasPointerCapture(e.pointerId))
      target.releasePointerCapture(e.pointerId);
  };

  const resetTranslate = () => {
    setTranslate({ x: 0, y: 0 });
    setScale(1);
  };

  const exportSvg = () => {
    const svg = svgContainer?.querySelector("svg");
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    if (!clone.getAttribute("width")) clone.setAttribute("width", "512");
    if (!clone.getAttribute("height")) clone.setAttribute("height", "512");
    const source = new XMLSerializer().serializeToString(clone);
    const blob = new Blob(
      [`<?xml version="1.0" encoding="UTF-8"?>\n${source}`],
      {
        type: "image/svg+xml",
      },
    );
    downloadBlob(blob, `${robot()}.svg`);
  };

  const applyDriveVariant = (name: DriveVariantName) => {
    setDrive({ ...driveVariants[name] });
  };
  const applyFaceVariant = (name: FaceVariantName) => {
    setFace({ ...faceVariants[name] });
  };
  const applyArmVariant = (name: ArmVariantName) => {
    setKipArm({ ...armVariants[name] });
  };
  const applyPusherVariant = (name: PusherVariantName) => {
    setGusPusher({ ...pusherVariants[name] });
  };
  const applyGazeDirection = (name: GazeDirectionName) => {
    setGaze(gazeDirections[name]);
  };

  const setSwerveAngle = (
    corner: "topLeft" | "topRight" | "bottomLeft" | "bottomRight",
    value: number,
  ) => {
    setDrive((prev) =>
      prev.kind === "swerve" ? { ...prev, [corner]: value } : prev,
    );
  };

  const setGaze = (value: number) => {
    setFace((prev) =>
      prev.kind === "looking-close" || prev.kind === "looking-far"
        ? { ...prev, gaze: value }
        : prev,
    );
  };

  const setArmAngle = (which: "base" | "joint", value: number) => {
    setKipArm((prev) =>
      prev.kind === "on" ? { ...prev, [which]: value } : prev,
    );
  };

  const toggleEffect = (effect: RobotEffect, enabled: boolean) => {
    setEffects((prev) => {
      const set = new Set(prev);
      if (enabled) set.add(effect);
      else set.delete(effect);
      return [...set];
    });
  };

  const updateKipConfig = <K extends keyof KipConfig>(
    key: K,
    value: KipConfig[K],
  ) => {
    setKipConfig((prev) => ({ ...prev, [key]: value }));
  };
  const updateGusConfig = <K extends keyof GusConfig>(
    key: K,
    value: GusConfig[K],
  ) => {
    setGusConfig((prev) => ({ ...prev, [key]: value }));
  };

  const restoreDefaults = () => {
    if (robot() === "kip") {
      setKipConfig({ ...KIP_DEFAULT_CONFIG });
    } else {
      setGusConfig({ ...GUS_DEFAULT_CONFIG });
    }
  };

  const exportJSON = createMemo(() => {
    const base = {
      robot: robot(),
      drive: drive(),
      face: face(),
      effects: effects(),
    };
    if (robot() === "kip") {
      return JSON.stringify(
        { ...base, arm: kipArm(), config: kipConfig() },
        null,
        2,
      );
    }
    return JSON.stringify(
      { ...base, pusher: gusPusher(), config: gusConfig() },
      null,
      2,
    );
  });

  const copyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportJSON());
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const registry: PanelRegistry = {
    robot: {
      title: () => (robot() === "kip" ? "Kip" : "Gus"),
      content: () => (
        <div class="flex h-full flex-col">
          <div
            ref={svgContainer}
            class="relative flex-1 min-h-0 overflow-hidden touch-none cursor-grab active:cursor-grabbing"
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            onWheel={onWheel}
            onDblClick={resetTranslate}
            title="Drag to move • Scroll to zoom • Double-click to recenter"
          >
            <div
              class="absolute inset-0"
              style={{
                transform: `translate(${translate().x}px, ${translate().y}px) scale(${scale()})`,
                "transform-origin": "center center",
              }}
            >
              <Show when={robot() === "kip"}>
                <Kip
                  drive={drive()}
                  face={face()}
                  arm={kipArm()}
                  effects={effects()}
                  config={kipConfig()}
                />
              </Show>
              <Show when={robot() === "gus"}>
                <Gus
                  drive={drive()}
                  face={face()}
                  pusher={gusPusher()}
                  effects={effects()}
                  config={gusConfig()}
                />
              </Show>
            </div>
          </div>
        </div>
      ),
    },
    exports: {
      title: "Export",
      content: () => (
        <div class="flex h-full flex-col gap-3 overflow-y-auto p-4">
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="rounded border border-background-offset bg-background-offset px-3 py-2 text-primary hover:bg-background"
              onClick={exportSvg}
            >
              Export SVG
            </button>
            <button
              type="button"
              class="rounded border border-background-offset bg-background-offset px-3 py-2 text-primary hover:bg-background"
              onClick={() => setExportOpen((v) => !v)}
            >
              {exportOpen() ? "Hide JSON" : "Export JSON"}
            </button>
            <button
              type="button"
              class="rounded border border-background-offset bg-background-offset px-3 py-2 text-primary hover:bg-background"
              onClick={restoreDefaults}
            >
              Restore defaults
            </button>
            <button
              type="button"
              class="rounded border border-background-offset bg-background-offset px-3 py-2 text-primary hover:bg-background"
              onClick={resetTranslate}
            >
              Recenter
            </button>
          </div>
          <Show when={exportOpen()}>
            <div class="flex min-h-0 flex-1 flex-col gap-2">
              <div class="flex items-center justify-between">
                <span class="text-foreground-muted text-xs">
                  Current configuration
                </span>
                <button
                  type="button"
                  class="text-accent-primary text-xs underline"
                  onClick={copyExport}
                >
                  {copied() ? "Copied" : "Copy to clipboard"}
                </button>
              </div>
              <textarea
                readonly
                class="min-h-0 flex-1 w-full resize-none rounded border border-background-offset bg-background-offset p-3 font-mono text-xs text-primary"
                value={exportJSON()}
              />
            </div>
          </Show>
        </div>
      ),
    },
    options: {
      title: "Options",
      content: () => (
        <div class="flex h-full flex-col gap-6 overflow-y-auto p-4">
          <Section title="Robot">
            <div class="flex gap-3">
              <For each={["kip", "gus"] as const}>
                {(r) => (
                  <label class="flex items-center gap-1 text-primary capitalize">
                    <input
                      type="radio"
                      name="robot"
                      value={r}
                      checked={robot() === r}
                      onChange={() => setRobot(r)}
                    />
                    {r}
                  </label>
                )}
              </For>
            </div>
          </Section>

          <Section title="Drive">
            <VariantSelect
              names={Object.keys(driveVariants) as DriveVariantName[]}
              current={matchingVariantName(drive(), driveVariants)}
              onPick={applyDriveVariant}
            />
            <Show when={drive().kind === "swerve" ? drive() : null}>
              {(sw) => (
                <div class="mt-3 grid grid-cols-2 gap-3">
                  <AngleSlider
                    label="top-left"
                    value={
                      (sw() as Extract<RobotDrive, { kind: "swerve" }>).topLeft
                    }
                    onInput={(v) => setSwerveAngle("topLeft", v)}
                  />
                  <AngleSlider
                    label="top-right"
                    value={
                      (sw() as Extract<RobotDrive, { kind: "swerve" }>).topRight
                    }
                    onInput={(v) => setSwerveAngle("topRight", v)}
                  />
                  <AngleSlider
                    label="bottom-left"
                    value={
                      (sw() as Extract<RobotDrive, { kind: "swerve" }>)
                        .bottomLeft
                    }
                    onInput={(v) => setSwerveAngle("bottomLeft", v)}
                  />
                  <AngleSlider
                    label="bottom-right"
                    value={
                      (sw() as Extract<RobotDrive, { kind: "swerve" }>)
                        .bottomRight
                    }
                    onInput={(v) => setSwerveAngle("bottomRight", v)}
                  />
                </div>
              )}
            </Show>
          </Section>

          <Section title="Face (eyes)">
            <VariantSelect
              names={Object.keys(faceVariants) as FaceVariantName[]}
              current={matchingVariantName(face(), faceVariants)}
              onPick={applyFaceVariant}
            />
            <Show
              when={
                face().kind === "looking-close" || face().kind === "looking-far"
                  ? face()
                  : null
              }
            >
              {(f) => (
                <div class="mt-3 flex flex-col gap-2 border-l border-background-offset pl-3">
                  <h3 class="text-foreground-muted text-xs uppercase tracking-wide">
                    Direction
                  </h3>
                  <VariantSelect
                    names={Object.keys(gazeDirections) as GazeDirectionName[]}
                    current={matchingVariantName(
                      (
                        f() as Extract<
                          RobotFace,
                          { kind: "looking-close" | "looking-far" }
                        >
                      ).gaze,
                      gazeDirections as Record<string, number>,
                    )}
                    onPick={applyGazeDirection}
                  />
                  <AngleSlider
                    label="gaze"
                    value={
                      (
                        f() as Extract<
                          RobotFace,
                          { kind: "looking-close" | "looking-far" }
                        >
                      ).gaze
                    }
                    onInput={setGaze}
                  />
                </div>
              )}
            </Show>
          </Section>

          <Show when={robot() === "kip"}>
            <Section title="Arm (Kip)">
              <VariantSelect
                names={Object.keys(armVariants) as ArmVariantName[]}
                current={matchingVariantName(kipArm(), armVariants)}
                onPick={applyArmVariant}
              />
              <Show when={kipArm().kind === "on" ? kipArm() : null}>
                {(a) => (
                  <div class="mt-3 grid grid-cols-2 gap-3">
                    <AngleSlider
                      label="base"
                      value={(a() as Extract<KipArm, { kind: "on" }>).base}
                      onInput={(v) => setArmAngle("base", v)}
                    />
                    <AngleSlider
                      label="joint"
                      value={(a() as Extract<KipArm, { kind: "on" }>).joint}
                      onInput={(v) => setArmAngle("joint", v)}
                    />
                  </div>
                )}
              </Show>
            </Section>
          </Show>

          <Show when={robot() === "gus"}>
            <Section title="Pusher (Gus)">
              <VariantSelect
                names={Object.keys(pusherVariants) as PusherVariantName[]}
                current={matchingVariantName(gusPusher(), pusherVariants)}
                onPick={applyPusherVariant}
              />
            </Section>
          </Show>

          <Section title="Effects">
            <div class="flex flex-col gap-2">
              <For each={ALL_EFFECTS}>
                {(effect) => (
                  <label class="flex items-center gap-2 text-primary">
                    <input
                      type="checkbox"
                      checked={effects().includes(effect)}
                      onChange={(e) =>
                        toggleEffect(effect, e.currentTarget.checked)
                      }
                    />
                    {effect}
                  </label>
                )}
              </For>
            </div>
          </Section>

          <For each={SHARED_CONFIG_GROUPS}>
            {(group) => (
              <Section title={group.title}>
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <For each={group.fields}>
                    {(field) => (
                      <Show
                        when={robot() === "kip"}
                        fallback={
                          <NumberSlider
                            label={field.label}
                            value={
                              gusConfig()[
                                field.key as keyof GusConfig
                              ] as number
                            }
                            defaultValue={
                              GUS_DEFAULT_CONFIG[
                                field.key as keyof GusConfig
                              ] as number
                            }
                            min={field.min}
                            max={field.max}
                            step={field.step}
                            onInput={(v) =>
                              updateGusConfig(
                                field.key as keyof GusConfig,
                                v as GusConfig[keyof GusConfig],
                              )
                            }
                          />
                        }
                      >
                        <NumberSlider
                          label={field.label}
                          value={
                            kipConfig()[field.key as keyof KipConfig] as number
                          }
                          defaultValue={
                            KIP_DEFAULT_CONFIG[
                              field.key as keyof KipConfig
                            ] as number
                          }
                          min={field.min}
                          max={field.max}
                          step={field.step}
                          onInput={(v) =>
                            updateKipConfig(
                              field.key as keyof KipConfig,
                              v as KipConfig[keyof KipConfig],
                            )
                          }
                        />
                      </Show>
                    )}
                  </For>
                </div>
              </Section>
            )}
          </For>

          <Show when={robot() === "kip"}>
            <Section title="Arm config (Kip)">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <For each={KIP_ARM_FIELDS}>
                  {(field) => (
                    <NumberSlider
                      label={field.label}
                      value={kipConfig()[field.key] as number}
                      defaultValue={KIP_DEFAULT_CONFIG[field.key] as number}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      onInput={(v) =>
                        updateKipConfig(
                          field.key,
                          v as KipConfig[typeof field.key],
                        )
                      }
                    />
                  )}
                </For>
              </div>
            </Section>
          </Show>

          <Show when={robot() === "gus"}>
            <Section title="Pusher config (Gus)">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <For each={GUS_PUSHER_FIELDS}>
                  {(field) => (
                    <NumberSlider
                      label={field.label}
                      value={gusConfig()[field.key] as number}
                      defaultValue={GUS_DEFAULT_CONFIG[field.key] as number}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      onInput={(v) =>
                        updateGusConfig(
                          field.key,
                          v as GusConfig[typeof field.key],
                        )
                      }
                    />
                  )}
                </For>
              </div>
            </Section>
          </Show>
        </div>
      ),
    },
  };

  const [layout, setLayout] = createSignal<PanelLayout>(
    split(
      "horizontal",
      [
        split(
          "vertical",
          [
            stack(["robot"], "robot", "robot-stack"),
            stack(["exports"], "exports", "exports-stack"),
          ],
          [65, 35],
          "left-col",
        ),
        stack(["options"], "options", "right"),
      ],
      [40, 60],
      "root",
    ),
  );

  return (
    <div class="flex h-dvh w-screen min-h-0 min-w-0 flex-col overflow-hidden">
      <TopBar />
      <div class="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <Workbench
          layout={layout()}
          registry={registry}
          onLayoutChange={setLayout}
        />
      </div>
    </div>
  );
}

function Section(props: { title: string; children: JSX.Element }) {
  return (
    <section class="flex flex-col gap-2">
      <h2 class="text-foreground-muted text-sm uppercase tracking-wide">
        {props.title}
      </h2>
      <div class="flex flex-col gap-2">{props.children}</div>
    </section>
  );
}

function VariantSelect<T extends string>(props: {
  names: readonly T[];
  current: string;
  onPick: (name: T) => void;
}) {
  return (
    <div class="flex items-center gap-2">
      <span class="text-foreground-muted text-xs tabular-nums shrink-0">
        {props.current}
      </span>
      <select
        class="flex-1 rounded border border-background-offset bg-background-offset px-3 py-2 text-primary text-sm"
        value=""
        onChange={(e) => {
          const v = e.currentTarget.value;
          if (v) {
            props.onPick(v as T);
            e.currentTarget.value = "";
          }
        }}
      >
        <option value="">pick a variant…</option>
        <For each={props.names}>
          {(name) => <option value={name}>{name}</option>}
        </For>
      </select>
    </div>
  );
}

function AngleSlider(props: {
  label: string;
  value: number;
  onInput: (value: number) => void;
}) {
  return (
    <label class="flex flex-col text-foreground-muted text-xs">
      <span class="flex justify-between">
        <span>{props.label}</span>
        <span class="tabular-nums">{props.value}°</span>
      </span>
      <input
        type="range"
        min={0}
        max={360}
        step={1}
        value={props.value}
        onInput={(e) => props.onInput(Number(e.currentTarget.value))}
      />
    </label>
  );
}

function NumberSlider(props: {
  label: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  onInput: (value: number) => void;
}) {
  const changed = () => props.value !== props.defaultValue;
  return (
    <label class="flex flex-col text-foreground-muted text-xs">
      <span class="flex justify-between items-center gap-2">
        <span classList={{ "text-accent-primary": changed() }}>
          {props.label}
        </span>
        <span class="flex items-center gap-2">
          <span class="tabular-nums">{props.value}</span>
          <Show when={changed()}>
            <button
              type="button"
              class="text-accent-primary leading-none"
              title={`Restore to ${props.defaultValue}`}
              onClick={() => props.onInput(props.defaultValue)}
            >
              ↺
            </button>
          </Show>
        </span>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onInput={(e) => props.onInput(Number(e.currentTarget.value))}
      />
    </label>
  );
}
