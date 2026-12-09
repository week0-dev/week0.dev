import type { GusPusher } from "./Gus";

export const pusherVariants = {
  none: { kind: "none" },
  pusher: { kind: "pusher" },
} as const satisfies Record<string, GusPusher>;

export type PusherVariantName = keyof typeof pusherVariants;
