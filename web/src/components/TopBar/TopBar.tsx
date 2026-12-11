import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { AiFillGithub } from "solid-icons/ai/AiFillGithub";
import { AiOutlineInfoCircle } from "solid-icons/ai/AiOutlineInfoCircle";
import { AiOutlineCloudDownload } from "solid-icons/ai/AiOutlineCloudDownload";
import { AiOutlineFullscreen } from "solid-icons/ai/AiOutlineFullscreen";
import { AiOutlineFullscreenExit } from "solid-icons/ai/AiOutlineFullscreenExit";
import { AiOutlineSetting } from "solid-icons/ai/AiOutlineSetting";
import { authClient } from "~/lib/auth-client";
import {
  useHideTopbarInFullscreen,
  useSession,
  useSessionMutable,
} from "@week0/db";
import { setHideTopbarInFullscreen } from "~/server/session";
import { m } from "~/paraglide/messages";
import { localizeHref } from "~/paraglide/runtime";
import {
  Hint,
  HoverCard,
  Logo,
  LogoSquare,
  TopBarShell,
  type TopBarVariant,
} from "@week0/ui";
import { ThemeToggle } from "../ThemeToggle/ThemeToggle";
import { AppThemePickerButton } from "../ThemePicker/AppThemePickerButton";
import { ProfileMenu } from "../ProfileMenu/ProfileMenu";
import { EnvironmentBadge } from "./EnvironmentBadge";
import { BreadcrumbNav, type BreadcrumbCrumbs } from "./BreadcrumbNav";
import { OfflineModal } from "~/offline/OfflineModal";
import { registerInstallPromptListeners } from "~/offline/install-prompt-store";

const RETURN_HINT_KEY = "week0:hint:return-to-courses-seen";

export function TopBar(
  props: {
    crumbs?: BreadcrumbCrumbs;
    showReturnHint?: boolean;
    variant?: TopBarVariant;
  } = {},
) {
  const session = useSession();
  const setOptimisticSession = useSessionMutable();
  const hidePref = useHideTopbarInFullscreen();
  const [offlineOpen, setOfflineOpen] = createSignal(false);
  const [isFullscreen, setIsFullscreen] = createSignal(false);
  const [peeking, setPeeking] = createSignal(false);
  const [promptOpen, setPromptOpen] = createSignal(false);

  async function onGithub() {
    await authClient.signIn.social({
      provider: "github",
      callbackURL: localizeHref("/"),
    });
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen();
    }
  }

  const shouldHide = () => isFullscreen() && hidePref() === true;

  function chooseHidePref(hide: boolean) {
    const prev = hidePref();
    setPromptOpen(false);
    setOptimisticSession({ hideTopbarInFullscreen: hide });
    setHideTopbarInFullscreen({
      data: { hideTopbarInFullscreen: hide },
    }).catch(() => {
      // On failure revert so the next fullscreen entry reprompts.
      setOptimisticSession({ hideTopbarInFullscreen: prev });
    });
  }

  onMount(() => {
    // One detection path for both button-initiated fullscreen
    // (requestFullscreen → display-mode: fullscreen) and native F11
    // (browser chrome collapses → display-mode: fullscreen). Reusing the
    // media query here means we don't need a second listener for F11.
    const mq = window.matchMedia("(display-mode: fullscreen)");
    const sync = () => {
      const fs = mq.matches;
      setIsFullscreen(fs);
      if (!fs) {
        setPeeking(false);
        setPromptOpen(false);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    onCleanup(() => mq.removeEventListener("change", sync));
  });

  // Open the one-time prompt when the user enters fullscreen with no
  // stored preference. Dismissing without choosing leaves the pref NULL,
  // so the next fullscreen entry will prompt again.
  createEffect(() => {
    if (isFullscreen() && hidePref() === null) setPromptOpen(true);
  });

  onMount(() => {
    // beforeinstallprompt only fires once per visit — stash it on first
    // render so the OfflineModal can prompt later even if the event
    // arrives before the user opens the modal.
    registerInstallPromptListeners();
  });

  // Peek: the whole bar sits inside a collapsing grid-row wrapper, so
  // when hidden it genuinely occupies 0 space. A thin hover strip at
  // viewport-top is the only overlay we need to let the user poke the
  // bar back into the layout; pointer leaving the wrapper puts it back.

  return (
    <>
      <Show when={shouldHide() && !peeking()}>
        <div
          aria-hidden="true"
          class="fixed inset-x-0 top-0 z-50 h-2"
          onPointerEnter={() => setPeeking(true)}
        />
      </Show>
      <div
        class="grid transition-[grid-template-rows] duration-200 ease-out"
        classList={{
          "grid-rows-[0fr]": shouldHide() && !peeking(),
          "grid-rows-[1fr]": !shouldHide() || peeking(),
        }}
        onPointerLeave={() => shouldHide() && setPeeking(false)}
      >
        <div class="min-h-0 overflow-hidden">
          <TopBarShell
            variant={props.variant}
            mobileRow={
              <>
                <Show when={props.crumbs}>
                  <div
                    class="flex items-center border-t border-app-border py-1.5 sm:hidden"
                    classList={{
                      "px-3": (props.variant ?? "docked") === "docked",
                      "px-5": props.variant === "floating",
                    }}
                  >
                    <BreadcrumbNav crumbs={props.crumbs!} />
                  </div>
                </Show>
                <Show when={!props.crumbs}>
                  <div
                    class="flex items-center gap-3 border-t border-app-border py-1.5 sm:hidden"
                    classList={{
                      "px-3": (props.variant ?? "docked") === "docked",
                      "px-5": props.variant === "floating",
                    }}
                  >
                    <a
                      href={localizeHref("/playground")}
                      class="text-xs hover:underline"
                    >
                      {m.nav_playground()}
                    </a>
                    <a
                      href={localizeHref("/discord")}
                      class="text-xs hover:underline"
                    >
                      {m.nav_discord()}
                    </a>
                    <a
                      href={localizeHref("/about")}
                      class="text-xs hover:underline"
                    >
                      {m.nav_about()}
                    </a>
                  </div>
                </Show>
              </>
            }
          >
            <div class="flex items-center gap-3">
              <Hint
                when={() =>
                  props.showReturnHint === true &&
                  typeof window !== "undefined" &&
                  window.localStorage.getItem(RETURN_HINT_KEY) !== "1"
                }
                onSeen={() => {
                  try {
                    window.localStorage.setItem(RETURN_HINT_KEY, "1");
                  } catch {
                    // localStorage can throw in private mode / quota — ignore.
                  }
                }}
                content={() => <>To return to courses click here</>}
              >
                {(ref) => (
                  <a
                    ref={ref as (el: HTMLAnchorElement) => void}
                    href={localizeHref("/")}
                    class="block text-inherit"
                  >
                    <Logo class="hidden h-[1.6rem] w-auto sm:block" />
                    <LogoSquare class="h-[1.6rem] w-[1.6rem] sm:hidden" />
                  </a>
                )}
              </Hint>
              <Show
                when={props.crumbs}
                fallback={
                  <div class="hidden items-center gap-3 sm:flex">
                    <a
                      href={localizeHref("/playground")}
                      class="text-xs hover:underline"
                    >
                      {m.nav_playground()}
                    </a>
                    {/*<a
                        href={localizeHref("/discord")}
                        class="text-xs hover:underline"
                      >
                        {m.nav_discord()}
                      </a>
                      <a
                        href={localizeHref("/faq")}
                        class="text-xs hover:underline"
                      >
                        {m.nav_faq()}
                      </a>
                      <a
                        href={localizeHref("/about")}
                        class="text-xs hover:underline"
                      >
                        {m.nav_about()}
                      </a>*/}
                  </div>
                }
              >
                <div class="hidden sm:block">
                  <BreadcrumbNav crumbs={props.crumbs!} />
                </div>
              </Show>
              <EnvironmentBadge />
            </div>
            <div class="flex items-center gap-2.5">
              <HoverCard content={() => <>View the source code on GitHub.</>}>
                {(ref) => (
                  <a
                    ref={ref as (el: HTMLAnchorElement) => void}
                    href="https://github.com/week0-dev/week0.dev"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="View source on GitHub"
                    class="rounded border border-background-offset p-1 text-base hover:bg-background-offset"
                  >
                    <AiFillGithub />
                  </a>
                )}
              </HoverCard>
              <HoverCard
                content={() => <>Install this site for offline access.</>}
              >
                {(ref) => (
                  <button
                    ref={ref}
                    type="button"
                    aria-label="Offline access"
                    onClick={() => setOfflineOpen(true)}
                    class="rounded border border-background-offset p-1 text-base hover:bg-background-offset"
                  >
                    <AiOutlineCloudDownload />
                  </button>
                )}
              </HoverCard>
              <HoverCard
                content={() => (
                  <>
                    {isFullscreen()
                      ? "Exit fullscreen."
                      : "Expand the page to fill the whole screen."}
                  </>
                )}
              >
                {(ref) => (
                  <button
                    ref={ref}
                    type="button"
                    aria-label={
                      isFullscreen() ? "Exit fullscreen" : "Enter fullscreen"
                    }
                    onClick={toggleFullscreen}
                    class="hidden rounded border border-background-offset p-1 text-base hover:bg-background-offset sm:inline-flex"
                  >
                    <Show
                      when={isFullscreen()}
                      fallback={<AiOutlineFullscreen />}
                    >
                      <AiOutlineFullscreenExit />
                    </Show>
                  </button>
                )}
              </HoverCard>
              <HoverCard
                content={() => <>Toggle between light and dark mode.</>}
              >
                {(ref) => (
                  <span ref={ref} class="inline-flex">
                    <ThemeToggle />
                  </span>
                )}
              </HoverCard>
              <HoverCard content={() => <>Pick a color theme.</>}>
                {(ref) => (
                  <span ref={ref} class="inline-flex">
                    <AppThemePickerButton />
                  </span>
                )}
              </HoverCard>
              <Show
                when={session() && !session()!.isAnonymous}
                fallback={
                  <div class="flex items-center gap-1.5">
                    <button
                      class="flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-background shadow-sm transition-all hover:bg-primary hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-focus"
                      onClick={onGithub}
                    >
                      <AiFillGithub class="text-sm" />
                      <span class="hidden sm:inline">
                        {m.nav_sign_in_github()}
                      </span>
                    </button>
                    <HoverCard content={() => <>Settings</>}>
                      {(ref) => (
                        <a
                          ref={ref as (el: HTMLAnchorElement) => void}
                          href={localizeHref("/settings")}
                          aria-label="Settings"
                          class="rounded border border-background-offset p-1 text-base hover:bg-background-offset"
                        >
                          <AiOutlineSetting />
                        </a>
                      )}
                    </HoverCard>
                    <div class="group relative flex items-center">
                      <button
                        type="button"
                        class="flex items-center justify-center rounded-full p-0.5 text-foreground-muted transition-colors hover:bg-interactive-active hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-focus"
                        aria-label={m.nav_account_info_aria()}
                      >
                        <AiOutlineInfoCircle class="text-base" />
                      </button>
                      <div
                        role="tooltip"
                        class="pointer-events-none absolute right-0 top-[calc(100%+0.5rem)] z-50 w-64 origin-top-right scale-95 rounded-md border border-background-offset bg-background px-3 py-2 text-xs text-foreground opacity-0 shadow-lg transition-all duration-150 group-hover:pointer-events-auto group-hover:scale-100 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:scale-100 group-focus-within:opacity-100"
                      >
                        {m.nav_account_info_tooltip()}
                      </div>
                    </div>
                  </div>
                }
              >
                <ProfileMenu />
              </Show>
            </div>
          </TopBarShell>
        </div>
      </div>
      <OfflineModal
        open={offlineOpen()}
        onClose={() => setOfflineOpen(false)}
      />
      <FullscreenTopbarPrompt
        open={promptOpen()}
        onDismiss={() => setPromptOpen(false)}
        onChoose={chooseHidePref}
      />
    </>
  );
}

function FullscreenTopbarPrompt(props: {
  open: boolean;
  onDismiss: () => void;
  onChoose: (hide: boolean) => void;
}) {
  return (
    <Show when={props.open}>
      <Portal>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Top bar in fullscreen"
          class="fixed inset-0 z-[60] flex items-center justify-center p-4"
          style={{ "background-color": "rgba(0, 0, 0, 0.6)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) props.onDismiss();
          }}
        >
          <div
            class="w-full max-w-md rounded-lg border border-background-offset bg-background p-5"
            style={{
              "box-shadow":
                "0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 10px 20px -5px rgba(0, 0, 0, 0.4)",
            }}
          >
            <h2 class="text-base font-semibold tracking-tight">
              Do you want to see the top bar in fullscreen?
            </h2>
            <p class="mt-2 text-sm text-foreground-muted">
              You will only see this once. This can be changed at any time in
              settings.
            </p>
            <div class="mt-5 flex justify-end gap-2">
              <button
                type="button"
                class="rounded border border-background-offset px-3 py-1.5 text-sm hover:bg-background-offset"
                onClick={() => props.onChoose(false)}
              >
                Show top bar
              </button>
              <button
                type="button"
                class="rounded border border-primary bg-primary px-3 py-1.5 text-sm text-background hover:bg-primary"
                onClick={() => props.onChoose(true)}
              >
                Hide top bar
              </button>
            </div>
          </div>
        </div>
      </Portal>
    </Show>
  );
}
