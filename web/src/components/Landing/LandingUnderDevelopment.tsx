import { tileFieldUrl } from "@week0/practice-field";
import { Logo } from "@week0/ui";
import { LazySleepingAnimation } from "~/components/Landing/LazySleepingAnimation";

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
        <div class="grid h-dvh w-screen place-content-center grid-cols-[min(92vw,560px)] grid-rows-[auto_auto_auto]">
          <div class="col-span-full row-span-3 grid grid-rows-subgrid">
            <div class="-mb-20 flex justify-center">
              <Logo class="h-14 w-auto" />
            </div>
            <div class="flex items-end justify-center">
              <div class="aspect-square w-full">
                <LazySleepingAnimation />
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
