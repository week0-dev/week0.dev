import type { Preview } from "storybook-solidjs-vite";
import { themeDecorator, themeGlobalTypes } from "@week0/themes/storybook";
import { storybookRouterDecorator } from "@week0/ui/storybook";
import "~/styles.css";
import "./preview.css";

export const globalTypes = themeGlobalTypes;

const preview: Preview = {
  decorators: [storybookRouterDecorator, themeDecorator],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: {
      test: "todo",
    },
  },
};

export default preview;
