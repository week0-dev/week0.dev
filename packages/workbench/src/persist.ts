import {
  createEffect,
  createSignal,
  type Accessor,
  type Setter,
} from "solid-js";
import type { PanelLayout } from "./types";

/**
 * Opt-in localStorage-backed layout signal. Call `layout()` to read and
 * `setLayout(next)` to write; the latest value is persisted to the given
 * key. If the stored value is malformed, falls back to `initial`.
 */
export function createPersistedLayout(
  key: string,
  initial: PanelLayout,
): [Accessor<PanelLayout>, Setter<PanelLayout>] {
  const start = loadLayout(key) ?? initial;
  const [layout, setLayout] = createSignal<PanelLayout>(start);

  createEffect(() => {
    saveLayout(key, layout());
  });

  return [layout, setLayout];
}

function loadLayout(key: string): PanelLayout | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as PanelLayout;
  } catch {
    return null;
  }
}

function saveLayout(key: string, layout: PanelLayout): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(layout));
  } catch {
    // quota / private mode — drop silently
  }
}
