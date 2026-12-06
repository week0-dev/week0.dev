import { createEffect, createSignal, Show } from "solid-js";
import { isServer } from "solid-js/web";
import { useRouter } from "@tanstack/solid-router";
import { useSession } from "@learnrobotics/db";
import { showModal } from "@learnrobotics/ui";
import {
  acceptTermsOfService,
  declineTermsOfService,
} from "~/server/session";
import { localizeHref } from "~/paraglide/runtime";
import { logger } from "~/lib/logger";

const log = logger.child({ scope: "terms-gate" });

/**
 * Mounts a blocking modal when the signed-in user hasn't accepted the
 * Terms of Service + Privacy Policy. Anonymous users are exempt. The
 * modal can't be dismissed by clicking the backdrop or pressing Escape;
 * the only exits are the Accept and Decline buttons.
 *
 * Decline is destructive: it cascades the user row (see
 * `declineTermsOfService` in web/src/server/session.ts) and hard-navigates
 * home, where the next request creates a fresh anonymous session.
 */
export function TermsGate() {
  if (isServer) return null;
  const session = useSession();
  let openedForUserId: string | null = null;

  createEffect(() => {
    const s = session();
    if (!s) return;
    if (s.isAnonymous) return;
    if (s.termsAcceptedAt != null) return;
    if (openedForUserId === s.userId) return;
    openedForUserId = s.userId;
    log.info({ userId: s.userId }, "opening terms gate modal");
    showModal(() => <TermsGateBody />, {
      size: "md",
      dismissOnBackdrop: false,
      dismissOnEscape: false,
    });
  });

  return null;
}

function TermsGateBody() {
  const router = useRouter();
  const [pending, setPending] = createSignal<null | "accept" | "decline">(null);
  const [error, setError] = createSignal<string | null>(null);

  async function accept() {
    setPending("accept");
    setError(null);
    try {
      const res = await acceptTermsOfService();
      log.info({ res }, "terms accepted");
      await router.invalidate();
      // The session summary now has a non-null termsAcceptedAt, so the
      // effect in TermsGate won't re-open; we can safely close.
      window.location.reload();
    } catch (err) {
      log.error({ err }, "acceptTermsOfService failed");
      setError("Couldn't save your acceptance. Try again?");
      setPending(null);
    }
  }

  async function decline() {
    setPending("decline");
    setError(null);
    try {
      const res = await declineTermsOfService();
      log.info({ res }, "terms declined");
      // Delete cascades; a reload hands us a fresh anonymous session.
      window.location.href = localizeHref("/");
    } catch (err) {
      log.error({ err }, "declineTermsOfService failed");
      setError("Couldn't complete the cancel. Try again?");
      setPending(null);
    }
  }

  return (
    <div class="p-6">
      <h2 class="text-lg font-semibold">Before you continue</h2>
      <p class="mt-3 text-sm text-foreground-muted">
        By continuing, I accept the{" "}
        <a
          href={localizeHref("/terms-of-service")}
          target="_blank"
          rel="noreferrer"
          class="underline text-accent-primary"
        >
          Terms of Service
        </a>{" "}
        and{" "}
        <a
          href={localizeHref("/privacy-policy")}
          target="_blank"
          rel="noreferrer"
          class="underline text-accent-primary"
        >
          Privacy Policy
        </a>
        .
      </p>
      <p class="mt-2 text-xs text-foreground-subtle">
        If you cancel, your newly-created account will be deleted and you'll
        return to browsing without signing in.
      </p>
      <Show when={error()}>
        <p class="mt-3 text-sm text-diagnostic-error">{error()}</p>
      </Show>
      <div class="mt-5 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={pending() !== null}
          onClick={decline}
          class="rounded border border-background-offset px-3 py-2 text-sm hover:bg-background-offset disabled:opacity-60"
        >
          {pending() === "decline" ? "Cancelling…" : "Cancel and delete account"}
        </button>
        <button
          type="button"
          disabled={pending() !== null}
          onClick={accept}
          class="rounded border border-accent-primary bg-accent-primary/10 px-3 py-2 text-sm text-accent-primary hover:bg-accent-primary/20 disabled:opacity-60"
        >
          {pending() === "accept" ? "Saving…" : "Accept and continue"}
        </button>
      </div>
    </div>
  );
}
