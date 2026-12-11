import { driver, type KipDriverDescriptor } from "./descriptor";
import { resolveDefaults } from "./schema";

export interface BoundStep<
  O extends Record<string, unknown> = Record<string, unknown>,
> {
  desc: KipDriverDescriptor<O>;
  opts: Partial<O>;
}

// Pair a driver descriptor with its invocation options. Preserves generics so
// the caller gets typechecked overrides.
export function bound<O extends Record<string, unknown>>(
  desc: KipDriverDescriptor<O>,
  opts?: Partial<O>,
): BoundStep<O> {
  return { desc, opts: opts ?? {} };
}

function assertTimelineKind(
  step: BoundStep,
  parent: "sequence" | "parallel",
): void {
  if (step.desc.body.kind !== "timeline") {
    throw new Error(
      `${parent}() requires timeline-kind drivers. "${step.desc.id}" is imperative.`,
    );
  }
}

// Run children one after another in a nested gsap timeline.
export function sequence(
  meta: { id: string; name: string; description?: string },
  ...steps: readonly BoundStep[]
): KipDriverDescriptor {
  for (const step of steps) assertTimelineKind(step, "sequence");
  return driver({
    id: meta.id,
    name: meta.name,
    description: meta.description ?? "",
    category: "composition",
    owns: Array.from(
      new Set(steps.flatMap((s) => s.desc.owns)),
    ) as KipDriverDescriptor["owns"],
    options: {},
    body: {
      kind: "timeline",
      create(_opts, controls) {
        const master = controls.gsap.timeline();
        for (const step of steps) {
          const resolvedOpts = resolveDefaults(step.desc.options, step.opts);
          const child = (
            step.desc.body as {
              kind: "timeline";
              create: (
                o: unknown,
                c: typeof controls,
              ) => gsap.core.Timeline | gsap.core.Tween;
            }
          ).create(resolvedOpts, controls);
          master.add(child); // ">" position default — append after previous
        }
        return master;
      },
    },
  });
}

// Run children simultaneously in a nested gsap timeline.
export function parallel(
  meta: { id: string; name: string; description?: string },
  ...steps: readonly BoundStep[]
): KipDriverDescriptor {
  for (const step of steps) assertTimelineKind(step, "parallel");
  return driver({
    id: meta.id,
    name: meta.name,
    description: meta.description ?? "",
    category: "composition",
    owns: Array.from(
      new Set(steps.flatMap((s) => s.desc.owns)),
    ) as KipDriverDescriptor["owns"],
    options: {},
    body: {
      kind: "timeline",
      create(_opts, controls) {
        const master = controls.gsap.timeline();
        for (const step of steps) {
          const resolvedOpts = resolveDefaults(step.desc.options, step.opts);
          const child = (
            step.desc.body as {
              kind: "timeline";
              create: (
                o: unknown,
                c: typeof controls,
              ) => gsap.core.Timeline | gsap.core.Tween;
            }
          ).create(resolvedOpts, controls);
          master.add(child, 0); // all children at t=0
        }
        return master;
      },
    },
  });
}
