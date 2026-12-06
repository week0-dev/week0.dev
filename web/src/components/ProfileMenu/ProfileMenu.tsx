import { Show } from "solid-js";
import { useRouter } from "@tanstack/solid-router";
import { authClient } from "~/lib/auth-client";
import { useSession } from "@learnrobotics/db";
import { useLocalizedNavigate } from "~/lib/use-localized-navigate";
import { HoverCard } from "@learnrobotics/ui";
import { m } from "~/paraglide/messages";

export function ProfileMenu() {
  const router = useRouter();
  const session = useSession();
  const navigate = useLocalizedNavigate();

  const initials = () => {
    const name = session()?.name ?? "";
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
  };

  async function onSignOut(close: () => void) {
    close();
    await authClient.signOut();
    await router.invalidate();
  }

  return (
    <HoverCard
      trigger="click"
      placement="bottom-end"
      content={(close) => (
        <div
          role="menu"
          class="w-40 overflow-hidden rounded border border-background-offset bg-background text-sm shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            class="block w-full px-2.5 py-1.5 text-left hover:bg-background-offset"
            onClick={() => {
              close();
              navigate("/settings");
            }}
          >
            {m.menu_settings()}
          </button>
          <Show when={session()?.isAdmin}>
            <button
              type="button"
              role="menuitem"
              class="block w-full px-2.5 py-1.5 text-left hover:bg-background-offset"
              onClick={() => {
                close();
                navigate("/admin");
              }}
            >
              {m.menu_admin()}
            </button>
            <button
              type="button"
              role="menuitem"
              class="block w-full px-2.5 py-1.5 text-left hover:bg-background-offset"
              onClick={() => {
                close();
                navigate("/dev/record");
              }}
            >
              Record
            </button>
          </Show>
          <button
            type="button"
            role="menuitem"
            class="block w-full px-2.5 py-1.5 text-left hover:bg-background-offset"
            onClick={() => onSignOut(close)}
          >
            {m.menu_logout()}
          </button>
        </div>
      )}
    >
      {(ref) => (
        <button
          ref={ref}
          type="button"
          class="flex items-center gap-1.5 rounded border border-background-offset px-1.5 py-0.5 text-xs hover:bg-background-offset"
          aria-haspopup="menu"
        >
          <Show
            when={session()?.image}
            fallback={
              <span class="flex h-5 w-5 items-center justify-center rounded-full bg-background-offset text-[0.65rem] font-medium">
                {initials()}
              </span>
            }
          >
            <img
              src={session()!.image!}
              alt=""
              class="h-5 w-5 rounded-full object-cover"
            />
          </Show>
          <span>{session()?.name}</span>
        </button>
      )}
    </HoverCard>
  );
}
