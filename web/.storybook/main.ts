import type { StorybookConfig } from "storybook-solidjs-vite";

const storiesGlob = (path: string) =>
  `../../${path}/**/*.stories.@(js|jsx|mjs|ts|tsx)`;

const config: StorybookConfig = {
  stories: [
    "../src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    storiesGlob("packages/2d-visualizations/src"),
    storiesGlob("packages/alu-74181/src"),
    storiesGlob("packages/editor/src"),
    storiesGlob("packages/hardware/src"),
    storiesGlob("packages/markdown/src"),
    storiesGlob("packages/practice-field/src"),
    storiesGlob("packages/quiz/src"),
    storiesGlob("packages/ui/src"),
    storiesGlob("packages/workbench/src"),
  ],
  addons: [
    "@chromatic-com/storybook",
    "@storybook/addon-vitest",
    "@storybook/addon-a11y",
    // @storybook/addon-docs is deliberately omitted. It globally hooks the
    // `.mdx` extension in Storybook's Vite dev server, so when a story
    // transitively pulls content via @week0/content's eager
    // `import.meta.glob("units/**/*.mdx")`, each lesson .mdx gets run through
    // both web/vite.config.ts's `@mdx-js/rollup` (enforce: "pre") AND
    // addon-docs' MDX compiler. The second pass sees the first pass's JS
    // output and chokes on `function _createMdxContent`. We have no
    // .docs.mdx pages and autodocs is explicitly disabled on the stories
    // that would use it, so dropping the addon costs nothing.
    "@storybook/addon-mcp",
    "@storybook/addon-themes",
  ],
  framework: "storybook-solidjs-vite",
};
export default config;
