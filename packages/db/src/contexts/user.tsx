import {
  createContext,
  createSignal,
  onCleanup,
  onMount,
  useContext,
  type JSX,
} from "solid-js";
import { isServer } from "solid-js/web";
import type { SessionSummary, Theme, ThemeKind } from "../data/session";

type UserDataCtx = {
  session: () => SessionSummary;
  /** Resolved light/dark. "light"/"dark" stored → that value; "system"
   *  → matchMedia; NULL (never set) → dark (the default). */
  effectiveTheme: () => Theme;
  /** Stored themeKind. NULL = never set → treated as dark by consumers. */
  themeKind: () => ThemeKind | null;
  favoriteLight: () => string | null;
  favoriteDark: () => string | null;
  tabSize: () => number;
  showMarkdownCopy: () => boolean;
  /** Raw stored value. NULL = never set (no explicit choice yet — the
   *  TopBar prompts on first fullscreen). true = hide, false = show. */
  hideTopbarInFullscreen: () => boolean | null;
};

export const DEFAULT_TAB_SIZE = 4;

const UserDataContext = createContext<UserDataCtx>();

export function UserDataProvider(props: {
  session: () => SessionSummary;
  children: JSX.Element;
}): JSX.Element {
  const [systemTheme, setSystemTheme] = createSignal<Theme>("light");

  onMount(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemTheme(mq.matches ? "dark" : "light");
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? "dark" : "light");
    };
    mq.addEventListener("change", onChange);
    onCleanup(() => mq.removeEventListener("change", onChange));
  });

  const themeKind = (): ThemeKind | null => {
    return props.session()?.themeKind ?? null;
  };

  const effectiveTheme = (): Theme => {
    const stored = themeKind();
    if (stored === "light" || stored === "dark") return stored;
    if (stored === "system") {
      if (isServer) return "light";
      return systemTheme();
    }
    return "dark";
  };

  const favoriteLight = (): string | null => {
    return props.session()?.favoriteLightTheme ?? null;
  };

  const favoriteDark = (): string | null => {
    return props.session()?.favoriteDarkTheme ?? null;
  };

  const tabSize = (): number => {
    const n = props.session()?.tabSize;
    return typeof n === "number" && Number.isInteger(n) && n > 0
      ? n
      : DEFAULT_TAB_SIZE;
  };

  const showMarkdownCopy = (): boolean => {
    const v = props.session()?.showMarkdownCopy;
    return typeof v === "boolean" ? v : true;
  };

  const hideTopbarInFullscreen = (): boolean | null => {
    const v = props.session()?.hideTopbarInFullscreen;
    return typeof v === "boolean" ? v : null;
  };

  return (
    <UserDataContext.Provider
      value={{
        session: props.session,
        effectiveTheme,
        themeKind,
        favoriteLight,
        favoriteDark,
        tabSize,
        showMarkdownCopy,
        hideTopbarInFullscreen,
      }}
    >
      {props.children}
    </UserDataContext.Provider>
  );
}

function useUserData(): UserDataCtx {
  const ctx = useContext(UserDataContext);
  if (!ctx) throw new Error("Hook must be used within UserDataProvider");
  return ctx;
}

export function useSession(): () => SessionSummary {
  return useUserData().session;
}

export function useTheme(): {
  effectiveTheme: () => Theme;
  themeKind: () => ThemeKind | null;
  favoriteLight: () => string | null;
  favoriteDark: () => string | null;
} {
  const { effectiveTheme, themeKind, favoriteLight, favoriteDark } =
    useUserData();
  return { effectiveTheme, themeKind, favoriteLight, favoriteDark };
}

export function useTabSize(): () => number {
  return useUserData().tabSize;
}

export function useShowMarkdownCopy(): () => boolean {
  return useUserData().showMarkdownCopy;
}

export function useHideTopbarInFullscreen(): () => boolean | null {
  return useUserData().hideTopbarInFullscreen;
}
