// Shared Storybook decorator for every package that renders themed
// components. Adds a palette-picker to the Storybook toolbar and calls
// `applyPalette` on the global state's value for each story.
//
// Usage (in any package's `.storybook/preview.tsx`):
//
//   import { themeGlobalTypes, themeDecorator } from "@week0/themes/storybook";
//   export const globalTypes = themeGlobalTypes;
//   export const decorators = [themeDecorator];

import { createEffect } from "solid-js";
import type { Decorator } from "storybook-solidjs-vite";
import { builtinThemes } from "./catalog";
import { applyPalette } from "./applyPalette";

const catalog = builtinThemes();

export const themeGlobalTypes = {
  theme: {
    name: "Theme",
    description: "Palette applied to every story",
    defaultValue:
      catalog.find((t) => t.meta.id === "learnrobotics-dark")?.meta.id ??
      catalog.find((t) => t.meta.kind === "dark")?.meta.id ??
      catalog[0]?.meta.id ??
      "vscode-dark",
    toolbar: {
      icon: "paintbrush",
      items: catalog.map((t) => ({
        value: t.meta.id,
        title: t.meta.name,
      })),
      dynamicTitle: true,
    },
  },
};

export const themeDecorator: Decorator = (Story, ctx) => {
  const requested = (ctx.globals as { theme?: string }).theme;
  createEffect(() => {
    if (requested) applyPalette(requested);
  });
  return Story();
};
