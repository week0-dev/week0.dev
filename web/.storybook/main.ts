import type { StorybookConfig } from "storybook-solidjs-vite";

const config: StorybookConfig = {
  stories: [
    "../src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    "../../packages/ui/src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    "../../packages/hardware/src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    "../../packages/workbench/src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    "../../packages/alu-74181/src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    "../../packages/2d-visualizations/src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    "../../packages/editor/src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    "../../packages/markdown/src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    "../../packages/quiz/src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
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
