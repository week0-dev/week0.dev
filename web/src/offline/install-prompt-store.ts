import { createSignal } from "solid-js";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "offline.install" });

type Outcome = "accepted" | "dismissed";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: Outcome; platform: string }>;
}

const [pending, setPending] = createSignal<BeforeInstallPromptEvent | null>(
  null,
);
const [installed, setInstalled] = createSignal(false);
let registered = false;

// Called once from app bootstrap (e.g. __root.tsx). Captures the
// beforeinstallprompt event - Chrome/Edge/Android only fire this once
// per visit and only if PWA install criteria are met, so we have to
// stash it for the OfflineModal to fire later.
export function registerInstallPromptListeners(): void {
  if (registered || typeof window === "undefined") return;
  registered = true;
  log.debug("install: listeners registered");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    setPending(e as BeforeInstallPromptEvent);
    log.info("install: beforeinstallprompt captured; prompt now available");
  });
  window.addEventListener("appinstalled", () => {
    setInstalled(true);
    setPending(null);
    log.info("install: appinstalled fired");
  });
}

export const canPrompt = () => pending() !== null;
export const isInstalled = installed;

export function isIOSStandaloneCapable(): boolean {
  if (typeof navigator === "undefined" || typeof window === "undefined")
    return false;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const inStandalone =
    (window.navigator as { standalone?: boolean }).standalone === true;
  return isIOS && !inStandalone;
}

export async function firePrompt(): Promise<Outcome | "unavailable" | "error"> {
  const ev = pending();
  if (!ev) {
    log.warn("install: prompt() called with no pending event");
    return "unavailable";
  }
  log.info("install: user triggered install prompt");
  try {
    await ev.prompt();
    const res = await ev.userChoice;
    setPending(null);
    log.info({ outcome: res.outcome }, "install: user choice");
    return res.outcome;
  } catch (err) {
    log.error({ err }, "install: prompt threw");
    return "error";
  }
}
