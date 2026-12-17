// Theme builder - a whole-page editor for authoring custom themes.
// Caller supplies `initial` (optional existing theme to edit) and
// `onSave` / `onExport` callbacks. The builder owns the working palette,
// applies it to the live DOM for preview, and emits the edited result
// through the callbacks.

import { createEffect, createMemo, createSignal, type JSX } from "solid-js";
import { downloadBlob } from "@week0/utils";
import type { Palette, PaletteRole, Theme } from "../types";
import { findBuiltinTheme, builtinThemes } from "../catalog";
import { applyPaletteTheme } from "../applyPalette";
import { RoleEditor } from "./RoleEditor";
import { MetaFields, type MetaFieldsValue } from "./MetaFields";
import { BuilderActions } from "./BuilderActions";
import { BuilderPreview } from "./BuilderPreview";

export type ThemeBuilderSavePayload = {
  meta: MetaFieldsValue;
  palette: Palette;
};

export type ThemeBuilderProps = {
  /** Theme to seed the builder with. If omitted, falls back to a
   *  built-in (default: vscode-dark). */
  initial?: Theme;
  onSave: (payload: ThemeBuilderSavePayload) => void | Promise<void>;
};

function defaultSeed(): Theme {
  const builtins = builtinThemes();
  return findBuiltinTheme("vscode-dark") ?? builtins[0]!;
}

function clone(p: Palette): Palette {
  return { ...p };
}

export function ThemeBuilder(props: ThemeBuilderProps): JSX.Element {
  const seed = props.initial ?? defaultSeed();

  const [meta, setMeta] = createSignal<MetaFieldsValue>({
    name: props.initial ? seed.meta.name : "My Custom Theme",
    kind: seed.meta.kind,
    monacoBase: seed.meta.monacoBase,
  });
  const [palette, setPalette] = createSignal<Palette>(clone(seed.palette));
  const [saving, setSaving] = createSignal(false);

  const canSave = createMemo(() => meta().name.trim().length > 0 && !saving());

  // Keep the page-level theme in sync with the working palette so the
  // Monaco preview + chrome preview share colors with every surface
  // outside the builder.
  createEffect(() => {
    applyPaletteTheme({
      meta: {
        id: "__builder-draft__",
        name: meta().name,
        kind: meta().kind,
        monacoBase: meta().monacoBase,
        source: "custom",
      },
      palette: palette(),
    });
  });

  function onRoleChange(role: PaletteRole, value: string) {
    setPalette((p) => ({ ...p, [role]: value }));
  }

  function revert() {
    setMeta({
      name: props.initial ? seed.meta.name : "My Custom Theme",
      kind: seed.meta.kind,
      monacoBase: seed.meta.monacoBase,
    });
    setPalette(clone(seed.palette));
  }

  function exportJson() {
    const colors: Record<string, string> = {};
    for (const [role, value] of Object.entries(palette())) {
      colors[role] = value;
    }
    const payload = {
      name: meta().name,
      kind: meta().kind,
      monacoBase: meta().monacoBase,
      source: "custom",
      colors,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const slug =
      meta()
        .name.toLowerCase()
        .replace(/[^a-z0-9]+/g, "-") || "theme";
    downloadBlob(blob, `${slug}.json`);
  }

  function loadFromJson(parsed: {
    name?: string;
    kind?: MetaFieldsValue["kind"];
    monacoBase?: MetaFieldsValue["monacoBase"];
    colors?: Partial<Record<string, string>>;
  }) {
    if (parsed.name) setMeta((m) => ({ ...m, name: parsed.name! }));
    if (parsed.kind) setMeta((m) => ({ ...m, kind: parsed.kind! }));
    if (parsed.monacoBase) {
      setMeta((m) => ({ ...m, monacoBase: parsed.monacoBase! }));
    }
    if (parsed.colors) {
      setPalette((p) => {
        const next = { ...p };
        for (const [role, value] of Object.entries(parsed.colors!)) {
          if (role in next && typeof value === "string") {
            next[role as PaletteRole] = value;
          }
        }
        return next;
      });
    }
  }

  async function onSave() {
    setSaving(true);
    try {
      await props.onSave({ meta: meta(), palette: palette() });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      class="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_minmax(0,22rem)]"
      data-testid="theme-builder"
    >
      <aside class="flex flex-col gap-4">
        <h1 class="text-xl font-semibold">Theme builder</h1>
        <p class="text-sm text-foreground-muted">
          Adjust each role on the left; the Java sample on the right renders
          live.
        </p>
        <MetaFields
          value={meta()}
          onChange={(patch) => setMeta((m) => ({ ...m, ...patch }))}
        />
        <BuilderActions
          canSave={canSave()}
          onSave={onSave}
          onRevert={revert}
          onExport={exportJson}
          onLoadJson={(parsed) =>
            loadFromJson({
              name: parsed.meta?.name,
              kind: parsed.meta?.kind,
              monacoBase: parsed.meta?.monacoBase,
              colors: parsed.colors,
            })
          }
        />
        <BuilderPreview palette={palette()} meta={meta()} />
      </aside>
      <section class="min-h-0 overflow-y-auto">
        <RoleEditor palette={palette()} onChange={onRoleChange} />
      </section>
    </div>
  );
}
