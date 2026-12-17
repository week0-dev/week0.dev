// Theme metadata fields - name, kind, Monaco base. Required for save
// and shown at the top of the builder.

import type { JSX } from "solid-js";
import type { MonacoBase, ThemeKind } from "../types";

export type MetaFieldsValue = {
  name: string;
  kind: ThemeKind;
  monacoBase: MonacoBase;
};

export type MetaFieldsProps = {
  value: MetaFieldsValue;
  onChange: (patch: Partial<MetaFieldsValue>) => void;
};

export function MetaFields(props: MetaFieldsProps): JSX.Element {
  return (
    <div class="flex flex-col gap-3" data-testid="meta-fields">
      <label class="flex flex-col gap-1 text-sm">
        <span class="text-xs font-medium text-foreground-muted">Name</span>
        <input
          type="text"
          value={props.value.name}
          onInput={(e) => props.onChange({ name: e.currentTarget.value })}
          placeholder="My Theme"
          class="rounded border border-background-offset px-2 py-1"
          required
          data-testid="meta-name"
        />
      </label>
      <label class="flex flex-col gap-1 text-sm">
        <span class="text-xs font-medium text-foreground-muted">Kind</span>
        <select
          value={props.value.kind}
          onChange={(e) =>
            props.onChange({ kind: e.currentTarget.value as ThemeKind })
          }
          class="rounded border border-background-offset bg-background px-2 py-1"
          data-testid="meta-kind"
        >
          <option value="light">Light</option>
          <option value="dark">Dark</option>
          <option value="high-contrast">High contrast</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-sm">
        <span class="text-xs font-medium text-foreground-muted">
          Monaco base
        </span>
        <select
          value={props.value.monacoBase}
          onChange={(e) =>
            props.onChange({
              monacoBase: e.currentTarget.value as MonacoBase,
            })
          }
          class="rounded border border-background-offset bg-background px-2 py-1"
          data-testid="meta-monaco-base"
        >
          <option value="vs">vs (light)</option>
          <option value="vs-dark">vs-dark</option>
          <option value="hc-light">hc-light</option>
          <option value="hc-black">hc-black</option>
        </select>
      </label>
    </div>
  );
}
