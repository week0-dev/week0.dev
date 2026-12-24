import type { StorybookConfig } from "storybook-solidjs-vite";

const siblingPackageStories = (name: string) =>
  `../../${name}/src/**/*.stories.@(js|jsx|mjs|ts|tsx)`;

const config: StorybookConfig = {
  stories: [
    siblingPackageStories("2d-visualizations"),
    siblingPackageStories("alu-74181"),
    siblingPackageStories("editor"),
    siblingPackageStories("hardware"),
    siblingPackageStories("markdown"),
    siblingPackageStories("practice-field"),
    siblingPackageStories("quiz"),
    siblingPackageStories("ui"),
    siblingPackageStories("workbench"),
    // Web app stories (ProfileMenu, TopBar, BreadcrumbNav, ThemeToggle,
    // ErrorPage, CourseDetail) are intentionally NOT globbed here. They
    // reach server-only code transitively through @week0/db (its session
    // module imports @tanstack/solid-start/server), which pulls Workers
    // virtuals and TanStack Start's runtime into Rollup's graph. Stubbing
    // every scheme turns into whack-a-mole. To re-enable: split @week0/db
    // into type-only exports + separate runtime, or push session mocks
    // into a stub subpath, so decorators.tsx doesn't drag server code in.
  ],
  addons: [
    "@chromatic-com/storybook",
    "@storybook/addon-vitest",
    "@storybook/addon-a11y",
    // @storybook/addon-docs is deliberately omitted. It globally hooks the
    // `.mdx` extension in Storybook's Vite dev server, so when a story
    // transitively pulls content via @week0/content's eager
    // `import.meta.glob("units/**/*.mdx")`, each lesson .mdx gets run through
    // both @week0/markdown/vite's mdx plugin (enforce: "pre") AND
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
