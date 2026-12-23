import { Show } from "solid-js";
import {
  useEnvironment,
  type Environment,
} from "~/lib/client/environment-context";
import { m } from "@week0/i18n/messages";

const STYLES: Record<Environment, { bg: string; label: () => string }> = {
  development: {
    bg: "bg-accent-danger",
    label: () => m.env_badge_development(),
  },
  preview: { bg: "bg-accent-primary", label: () => m.env_badge_preview() },
  production: {
    bg: "bg-diagnostic-success",
    label: () => m.env_badge_production(),
  },
};

export function EnvironmentBadge() {
  const environment = useEnvironment();
  return (
    <Show when={environment()}>
      {(env) => (
        <span
          class={`${STYLES[env()].bg} rounded px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-primary`}
        >
          {STYLES[env()].label()}
        </span>
      )}
    </Show>
  );
}
