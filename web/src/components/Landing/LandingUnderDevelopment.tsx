import {
  AnimatedKip,
  kipSleep,
  swerveSleep,
  wakeOnHover,
} from "@week0/animations/robot";
import { armVariants } from "@week0/2d-visualizations";
import { tileFieldUrl } from "@week0/practice-field";
import { Logo } from "@week0/ui";

export function LandingUnderDevelopment() {
  return (
    <div class="relative">
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 opacity-5 mix-blend-screen"
        style={{
          "background-image": `url(${tileFieldUrl})`,
          "background-repeat": "repeat",
          "background-size": "140px 140px",
          "background-position": "center",
        }}
      />
      <main>
        <div class="grid h-screen w-screen place-content-center grid-cols-[min(92vw,560px)] grid-rows-[auto_auto_auto]">
          <div class="col-span-full row-span-3 grid grid-rows-subgrid">
            <div class="-mb-20 flex justify-center">
              <Logo class="h-14 w-auto" />
            </div>
            <div class="flex items-end justify-center">
              <div class="aspect-square w-full">
                <AnimatedKip
                  drive={{
                    kind: "swerve",
                    topLeft: 30,
                    topRight: -30,
                    bottomLeft: -30,
                    bottomRight: 30,
                  }}
                  face={{ kind: "asleep" }}
                  arm={armVariants.stowed}
                  effects={["sleeping"]}
                  animations={[kipSleep(), swerveSleep(), wakeOnHover()]}
                />
              </div>
            </div>
            <section class="-mt-24 space-y-5 text-center">
              <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl">
                This site is being developed, come back later!
              </h1>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
