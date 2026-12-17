// Save / Export / Revert / Load from JSON controls. Fully controlled -
// the builder itself holds workingPalette state; these buttons invoke
// callbacks the route wires to server fns.

import type { JSX } from "solid-js";
import type { MetaFieldsValue } from "./MetaFields";
import type { Palette } from "../types";

export type BuilderActionsProps = {
  canSave: boolean;
  onSave: () => void;
  onRevert: () => void;
  onLoadJson: (parsed: {
    meta: Partial<MetaFieldsValue>;
    colors: Partial<Record<keyof Palette, string>>;
  }) => void;
  onExport: () => void;
};

export function BuilderActions(props: BuilderActionsProps): JSX.Element {
  async function handleFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text();
    try {
      const parsed = JSON.parse(text);
      props.onLoadJson(parsed);
    } catch {
      // Silent on bad JSON - a toast would be nicer but is a route-level
      // concern. Shape errors surface once the builder tries to apply.
    }
    input.value = "";
  }

  return (
    <div
      class="flex flex-wrap items-center gap-2"
      data-testid="builder-actions"
    >
      <button
        type="button"
        disabled={!props.canSave}
        onClick={props.onSave}
        class="rounded border border-background-offset bg-background-offset px-3 py-1 text-sm text-foreground hover:bg-primary hover:text-background disabled:opacity-50"
        data-testid="builder-save"
      >
        Save as custom theme
      </button>
      <button
        type="button"
        onClick={props.onExport}
        class="rounded border border-background-offset px-3 py-1 text-sm text-foreground-muted hover:bg-background-offset hover:text-foreground"
        data-testid="builder-export"
      >
        Export JSON
      </button>
      <label class="cursor-pointer rounded border border-background-offset px-3 py-1 text-sm text-foreground-muted hover:bg-background-offset hover:text-foreground">
        Load from JSON
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => handleFile(e.currentTarget)}
          class="hidden"
          data-testid="builder-load-json"
        />
      </label>
      <button
        type="button"
        onClick={props.onRevert}
        class="ml-auto rounded border border-background-offset px-3 py-1 text-sm text-foreground-muted hover:bg-background-offset hover:text-foreground"
        data-testid="builder-revert"
      >
        Revert
      </button>
    </div>
  );
}
