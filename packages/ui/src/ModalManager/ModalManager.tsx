import {
  createContext,
  createSignal,
  JSX,
  onCleanup,
  onMount,
  Show,
  useContext,
  type Component,
} from "solid-js";
import { Dynamic } from "solid-js/web";
import { useIsMobile } from "@week0/utils";

/**
 * Visual style of the overlay panel.
 * - `modal`  — rounded card with shadow + backdrop. Classic dialog.
 * - `panel`  — rounded card, no backdrop. Floats over the main content.
 * - `bare`   — no card chrome at all; caller fully owns the look.
 */
export type OverlayVariant = "modal" | "panel" | "bare";

/** Named widths. Numbers map onto a 12-column grid. */
export type OverlaySize = "sm" | "md" | "lg" | "xl" | "full";

export type OverlayAnchor =
  | "center"
  | "top"
  | "top-start"
  | "top-end"
  | "bottom"
  | "bottom-start"
  | "bottom-end"
  | "start"
  | "end";

/** Explicit 12×12 grid placement. 1-indexed, end exclusive. */
export type OverlayPlacement = {
  colStart?: number;
  colEnd?: number;
  rowStart?: number;
  rowEnd?: number;
};

export type OverlayOptions = {
  variant?: OverlayVariant;
  size?: OverlaySize;
  anchor?: OverlayAnchor;
  /** Overrides size + anchor when provided. */
  placement?: OverlayPlacement;
  /** Dim backdrop. Default: true for `modal`, false otherwise. */
  backdrop?: boolean;
  /** Click outside to dismiss. Default: true. */
  dismissOnBackdrop?: boolean;
  /** Close on Escape. Default: true. */
  dismissOnEscape?: boolean;
  /** Fires after close. */
  onClose?: () => void;
};

type ModalContextValue = {
  open: (render: Component, options?: OverlayOptions) => void;
  /**
   * Closes if an overlay is already open; otherwise opens with the given
   * render + options. Use from triggers that double as dismiss affordances
   * (breadcrumb nav, command menu) so repeated clicks on the trigger don't
   * stack opens.
   */
  toggle: (render: Component, options?: OverlayOptions) => void;
  close: () => void;
  isOpen: () => boolean;
};

const ModalContext = createContext<ModalContextValue>();

export function useModal(): ModalContextValue {
  const ctx = useContext(ModalContext);
  if (!ctx) {
    throw new Error("useModal must be used within ModalManagerProvider");
  }
  return ctx;
}

// Module-level handle to the mounted provider, so callers anywhere in
// the tree can `showModal(...)` without routing through `useModal()`.
// Set by `ModalManagerProvider` onMount, cleared on cleanup. Only one
// provider should mount at a time (the root one in `__root.tsx`).
let activeController: ModalContextValue | null = null;

function requireController(where: string): ModalContextValue | null {
  if (activeController) return activeController;
  if (typeof console !== "undefined") {
    console.warn(
      `${where} called before <ModalManagerProvider> mounted; dropping call`,
    );
  }
  return null;
}

/**
 * The common case: centered, dim backdrop, gentle shadow. Returns a
 * function that closes the opened modal (safe to call even if the user
 * already dismissed it).
 *
 * Equivalent to `useModal().open(render, { variant: "modal", anchor:
 * "center", ...options })` but callable from anywhere without threading
 * the hook.
 */
export function showModal(
  render: Component,
  options: Omit<OverlayOptions, "variant"> = {},
): () => void {
  const ctrl = requireController("showModal");
  if (!ctrl) return () => {};
  ctrl.open(render, {
    variant: "modal",
    anchor: options.anchor ?? "center",
    size: options.size ?? "md",
    ...options,
  });
  return ctrl.close;
}

/**
 * A floating panel — rounded card, soft shadow, no backdrop. Use for
 * non-blocking surfaces (breadcrumb navigator, command menu). Default
 * anchor is `top-end`; override via `options.anchor` or `options.placement`.
 */
export function showPanel(
  render: Component,
  options: Omit<OverlayOptions, "variant"> = {},
): () => void {
  const ctrl = requireController("showPanel");
  if (!ctrl) return () => {};
  ctrl.open(render, {
    variant: "panel",
    anchor: options.anchor ?? "top-end",
    size: options.size ?? "md",
    ...options,
  });
  return ctrl.close;
}

/** Close whichever overlay is currently open. No-op if none. */
export function closeModal(): void {
  activeController?.close();
}

const SIZE_COLS: Record<OverlaySize, number> = {
  sm: 4,
  md: 6,
  lg: 8,
  xl: 10,
  full: 12,
};
const SIZE_ROWS: Record<OverlaySize, number> = {
  sm: 4,
  md: 6,
  lg: 8,
  xl: 10,
  full: 12,
};

function resolvePlacement(
  size: OverlaySize,
  anchor: OverlayAnchor,
): Required<OverlayPlacement> {
  const colSpan = SIZE_COLS[size];
  const rowSpan = SIZE_ROWS[size];
  const centerColStart = Math.max(1, Math.floor((12 - colSpan) / 2) + 1);
  const centerRowStart = Math.max(1, Math.floor((12 - rowSpan) / 2) + 1);

  const horiz = {
    start: [1, 1 + colSpan] as const,
    center: [centerColStart, centerColStart + colSpan] as const,
    end: [13 - colSpan, 13] as const,
  };
  const vert = {
    top: [1, 1 + rowSpan] as const,
    middle: [centerRowStart, centerRowStart + rowSpan] as const,
    bottom: [13 - rowSpan, 13] as const,
  };

  const map: Record<OverlayAnchor, [keyof typeof horiz, keyof typeof vert]> = {
    center: ["center", "middle"],
    top: ["center", "top"],
    "top-start": ["start", "top"],
    "top-end": ["end", "top"],
    bottom: ["center", "bottom"],
    "bottom-start": ["start", "bottom"],
    "bottom-end": ["end", "bottom"],
    start: ["start", "middle"],
    end: ["end", "middle"],
  };

  const [h, v] = map[anchor];
  const [colStart, colEnd] = horiz[h];
  const [rowStart, rowEnd] = vert[v];
  return { colStart, colEnd, rowStart, rowEnd };
}

const VARIANT_CLASSES: Record<OverlayVariant, string> = {
  modal: "rounded-lg border border-app-border bg-background",
  panel: "rounded-lg border border-app-border bg-background",
  bare: "",
};

// Inline box-shadow — our @theme wipes `--color-*`, so
// `shadow-black/N` resolves to a transparent `--tw-shadow-color`.
// Shadows are depth cues, not palette roles; owning them here
// means ModalManager actually delivers the lift.
const STRUCTURAL_SHADOW: Record<OverlayVariant, string | undefined> = {
  modal:
    "0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 10px 20px -5px rgba(0, 0, 0, 0.4)",
  panel: "0 10px 15px -3px rgba(0, 0, 0, 0.3)",
  bare: undefined,
};

export function ModalManagerProvider(props: {
  children: JSX.Element;
}): JSX.Element {
  const [content, setContent] = createSignal<Component | null>(null);
  const [opts, setOpts] = createSignal<OverlayOptions>({});

  const open = (render: Component, options: OverlayOptions = {}) => {
    console.log("[ModalManager] open", {
      variant: options.variant ?? "modal",
      size: options.size ?? "md",
      anchor: options.anchor ?? "center",
      replacing: content() !== null,
    });
    setOpts(options);
    setContent(() => render);
  };
  const close = () => {
    const o = opts();
    if (content() === null) return;
    console.log("[ModalManager] close", {
      variant: o.variant ?? "modal",
      anchor: o.anchor ?? "center",
    });
    setContent(null);
    o.onClose?.();
  };
  const toggle = (render: Component, options: OverlayOptions = {}) => {
    if (content() !== null) close();
    else open(render, options);
  };
  const isOpen = () => content() !== null;

  const controller: ModalContextValue = { open, toggle, close, isOpen };

  onMount(() => {
    activeController = controller;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (!isOpen()) return;
      if (opts().dismissOnEscape === false) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => {
      window.removeEventListener("keydown", onKey);
      if (activeController === controller) activeController = null;
    });
  });

  const isMobile = useIsMobile();

  return (
    <ModalContext.Provider value={controller}>
      {props.children}
      <Show when={content()}>
        {/* Derived values read `opts()` reactively so swapping one
         * open overlay for another (different size/variant/anchor)
         * updates the placement + chrome instead of keeping the
         * first open's options frozen. */}
        {(_) => {
          const variant = (): OverlayVariant => opts().variant ?? "modal";
          // Narrow viewports have no room for the 12-col grid math —
          // every requested size collapses to `full` so the modal uses
          // the visible viewport instead of a cramped middle strip.
          // Explicit `placement` still wins (caller opted out).
          const requestedSize = (): OverlaySize => opts().size ?? "md";
          const size = (): OverlaySize =>
            isMobile() && !opts().placement ? "full" : requestedSize();
          const anchor = (): OverlayAnchor => opts().anchor ?? "center";
          const placement = (): Required<OverlayPlacement> => ({
            ...resolvePlacement(size(), anchor()),
            ...opts().placement,
          });
          // Modals are structurally dim-backed: a modal without a
          // backdrop isn't a modal. Panels/bare can opt in.
          const showBackdrop = () =>
            variant() === "modal" ? true : (opts().backdrop ?? false);
          const dismissOnBackdrop = () => opts().dismissOnBackdrop ?? true;

          return (
            <OverlayRoot
              onBackdropClick={() => {
                if (dismissOnBackdrop()) close();
              }}
              showBackdrop={showBackdrop()}
            >
              <div
                class={`min-h-0 overflow-hidden ${VARIANT_CLASSES[variant()]}`}
                style={{
                  "grid-column": `${placement().colStart} / ${placement().colEnd}`,
                  "grid-row": `${placement().rowStart} / ${placement().rowEnd}`,
                  "box-shadow": STRUCTURAL_SHADOW[variant()],
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div class="h-full overflow-y-auto overscroll-contain">
                  <Dynamic component={content()!} />
                </div>
              </div>
            </OverlayRoot>
          );
        }}
      </Show>
    </ModalContext.Provider>
  );
}

/**
 * Full-viewport click-catcher. The dim scrim also covers the full
 * viewport (including the top bar) so clicks anywhere outside the panel
 * dismiss. The grid itself stays offset below the top bar via
 * `--topbar-h` (defaults to 3.5rem) so panels never render over nav.
 */
function OverlayRoot(props: {
  children: JSX.Element;
  showBackdrop: boolean;
  onBackdropClick?: () => void;
}) {
  return (
    <div class="fixed inset-0 z-40" onClick={props.onBackdropClick}>
      <Show when={props.showBackdrop}>
        {/* Scrim is intentionally a raw rgba — our @theme wipes
         * `--color-*`, so `bg-black/40` would resolve to transparent.
         * A modal dim isn't a palette role; it's always dark. */}
        <div
          class="absolute inset-0"
          style={{ "background-color": "rgba(0, 0, 0, 0.6)" }}
        />
      </Show>
      <div
        class="relative grid w-full gap-0 p-4"
        style={{
          "margin-top": "var(--topbar-h, 3.5rem)",
          height: "calc(100% - var(--topbar-h, 3.5rem))",
          "grid-template-columns": "repeat(12, minmax(0, 1fr))",
          "grid-template-rows": "repeat(12, minmax(0, 1fr))",
        }}
      >
        {props.children}
      </div>
    </div>
  );
}
