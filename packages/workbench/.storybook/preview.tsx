import type { Preview } from "storybook-solidjs-vite";
import { themeDecorator, themeGlobalTypes } from "@week0/themes/storybook";
import { storybookRouterDecorator } from "@week0/ui/storybook";
import "./tailwind.css";
import "./preview.css";

export const globalTypes = themeGlobalTypes;

const preview: Preview = {
  decorators: [storybookRouterDecorator, themeDecorator],
  parameters: {
    a11y: { test: "todo" },
  },
};

export default preview;
