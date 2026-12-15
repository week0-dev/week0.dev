import type { Decorator } from "storybook-solidjs-vite";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/solid-router";

// TanStack `Link` and `useNavigate` both call `useRouter()` at render, so
// stories that mount a component importing them (NavCard, LessonNav,
// ReadingLesson, …) throw in Storybook without a router context. This
// decorator spins up a minimal in-memory router and provides its context —
// no route matching, just enough for `useRouter()` to resolve.

const rootRoute = createRootRoute();
const stubRouter = createRouter({
  routeTree: rootRoute,
  history: createMemoryHistory({ initialEntries: ["/"] }),
});

export const storybookRouterDecorator: Decorator = (Story) => (
  <RouterContextProvider router={stubRouter}>
    {() => <Story />}
  </RouterContextProvider>
);
