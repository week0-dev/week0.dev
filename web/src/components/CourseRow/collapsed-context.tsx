import { createContext, createSignal, useContext, type JSX } from "solid-js";
import { collapseCourse, expandCourse } from "~/server/collapsed-courses";
import { logger } from "~/lib/logger";

const log = logger.child({ scope: "collapsed-courses" });

type CollapsedCoursesContext = {
  isCollapsed: (slug: string) => boolean;
  toggle: (slug: string) => void;
};

const Context = createContext<CollapsedCoursesContext>({
  isCollapsed: () => false,
  toggle: () => {},
});

export function CollapsedCoursesProvider(props: {
  initial: string[];
  children: JSX.Element;
}): JSX.Element {
  const [collapsed, setCollapsed] = createSignal<Set<string>>(
    new Set(props.initial),
  );

  const toggle = (slug: string) => {
    const willCollapse = !collapsed().has(slug);
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (willCollapse) next.add(slug);
      else next.delete(slug);
      return next;
    });
    const call = willCollapse ? collapseCourse : expandCourse;
    void call({ data: { courseSlug: slug } }).catch((err) => {
      log.warn({ err, slug, willCollapse }, "collapsed-course write failed");
    });
  };

  return (
    <Context.Provider
      value={{
        isCollapsed: (slug) => collapsed().has(slug),
        toggle,
      }}
    >
      {props.children}
    </Context.Provider>
  );
}

export function useCollapsedCourses(): CollapsedCoursesContext {
  return useContext(Context);
}
