// One editable row in the theme builder - role label on the left, a
// small square swatch, a hex input, and (collapsible) the Google color
// picker from the vendored solid-color subset.
//
// Hex input validates `#RRGGBB` / `#RGB`. Paste replaces, Enter commits.
// The Google picker's `onChange` fires on every drag - we debounce in
// the parent so apply-palette runs don't spam on each mousemove.

import { createMemo, createSignal, Show, type JSX } from "solid-js";
import type { PaletteRole } from "../types";
import { GooglePicker } from "../vendored/solid-color";

export type RoleRowProps = {
  role: PaletteRole;
  value: string;
  onChange: (next: string) => void;
};

function normalizeHexInput(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (/^[0-9a-f]{6}$/.test(trimmed)) return `#${trimmed}`;
  return null;
}

export function RoleRow(props: RoleRowProps): JSX.Element {
  const [expanded, setExpanded] = createSignal(false);
  const [draftHex, setDraftHex] = createSignal(props.value);
  const [invalid, setInvalid] = createSignal(false);

  // Keep the local draft in sync when the parent palette changes under
  // us (e.g. a theme is loaded).
  const current = createMemo(() => props.value);

  function commit(raw: string) {
    const next = normalizeHexInput(raw);
    if (next) {
      setInvalid(false);
      props.onChange(next);
    } else {
      setInvalid(true);
    }
  }

  return (
    <div
      class="flex flex-col gap-2 rounded border border-background-offset px-3 py-2"
      data-testid={`role-row-${props.role}`}
    >
      <div class="flex items-center gap-3">
        <button
          type="button"
          aria-expanded={expanded()}
          aria-label={`Toggle picker for ${props.role}`}
          onClick={() => setExpanded((v) => !v)}
          class="h-6 w-6 shrink-0 rounded border border-background-offset"
          style={{ "background-color": current() }}
        />
        <span class="flex-1 font-mono text-xs text-foreground-muted">
          {props.role}
        </span>
        <input
          type="text"
          value={draftHex()}
          onInput={(e) => setDraftHex(e.currentTarget.value)}
          onPaste={(e) => {
            // Let the default paste insert text; then read + commit on
            // next tick so the input reflects the pasted value first.
            queueMicrotask(() => commit((e.target as HTMLInputElement).value));
          }}
          onBlur={() => commit(draftHex())}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
          onFocus={(e) => e.currentTarget.select()}
          classList={{
            "w-24 rounded border px-2 py-1 font-mono text-xs": true,
            "border-background-offset": !invalid(),
            "border-diagnostic-error": invalid(),
          }}
          aria-invalid={invalid()}
          data-testid={`role-row-hex-${props.role}`}
        />
      </div>
      <Show when={expanded()}>
        <div class="pl-9">
          <GooglePicker
            color={current()}
            width="240px"
            onChange={(c: { hex: string }) =>
              props.onChange(`#${c.hex.replace(/^#/, "")}`)
            }
          />
        </div>
      </Show>
    </div>
  );
}
