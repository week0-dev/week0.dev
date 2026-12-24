import {
  createContext,
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  useContext,
  type JSX,
} from "solid-js";
import { isServer } from "solid-js/web";
import type { SessionSummary, Theme, ThemeKind } from "../data/session";

// Optimistic overrides layered on top of the loader-provided session. Lets
// mutations flip the UI synchronously and persist in the background, instead
// of awaiting a server fn + `router.invalidate()` (which costs three
// sequential D1 round-trips against the root `beforeLoad`). Overrides
// self-clear once the base session catches up - see the `createEffect`
// reconcile below.
type SessionPatch = Partial<NonNullable<SessionSummary>>;

type UserDataCtx = {
  session: () => SessionSummary;
  /** Resolved light/dark. "light"/"dark" stored → that value; "system"
   *  → matchMedia; NULL (never set) → dark (the default). */
  effectiveTheme: () => Theme;
  /** Stored themeKind. NULL = never set → treated as dark by consumers. */
  themeKind: () => ThemeKind | null;
  /** Merge a patch onto the session override. Keys drop from the override
   *  automatically once the base loader resolves to the same value. */
  setOptimisticSession: (patch: SessionPatch) => void;
  favoriteLight: () => string | null;
  favoriteDark: () => string | null;
  tabSize: () => number;
  showMarkdownCopy: () => boolean;
  /** Raw stored value. NULL = never set (no explicit choice yet - the
   *  TopBar prompts on first fullscreen). true = hide, false = show. */
  hideTopbarInFullscreen: () => boolean | null;
  /** Reveal lesson code regions fenced by // week0:startHide /
   *  // week0:endHide. Default false (regions hidden). */
  showHiddenCodeSections: () => boolean;
  /** Reveal lesson content marked as advanced. Default false. */
  showAdvanced: () => boolean;
  /** Reveal the hidden "Behind week0" unit (authoring docs) in lesson
   *  nav + landing page. Default false. */
  showContributing: () => boolean;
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

  const [overrides, setOverrides] = createSignal<SessionPatch>({});

  const setOptimisticSession = (patch: SessionPatch) => {
    setOverrides((prev) => ({ ...prev, ...patch }));
  };

  // Reconcile: when the base session resolves to the same value as an
  // override entry, drop that entry so the base is source-of-truth. If the
  // base commits a different value (e.g. a concurrent writer), the base
  // still wins because `session()` only reads overrides to fill gaps.
  createEffect(() => {
    const base = props.session();
    if (!base) return;
    const curr = overrides();
    let changed = false;
    const next: SessionPatch = {};
    for (const key of Object.keys(curr) as (keyof SessionPatch)[]) {
      const baseVal = base[key];
      if (curr[key] === baseVal) {
        changed = true;
      } else {
        // TS can't infer that `curr[key]` matches `next[key]`'s per-key type
        // through the generic Partial index - the runtime value is correct.
        (next as Record<string, unknown>)[key] = curr[key];
      }
    }
    if (changed) setOverrides(next);
  });

  const session = (): SessionSummary => {
    const base = props.session();
    if (!base) return base;
    const curr = overrides();
    return Object.keys(curr).length === 0 ? base : { ...base, ...curr };
  };

  const themeKind = (): ThemeKind | null => {
    return session()?.themeKind ?? null;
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
    return session()?.favoriteLightTheme ?? null;
  };

  const favoriteDark = (): string | null => {
    return session()?.favoriteDarkTheme ?? null;
  };

  const tabSize = (): number => {
    const n = session()?.tabSize;
    return typeof n === "number" && Number.isInteger(n) && n > 0
      ? n
      : DEFAULT_TAB_SIZE;
  };

  const showMarkdownCopy = (): boolean => {
    const v = session()?.showMarkdownCopy;
    return typeof v === "boolean" ? v : true;
  };

  const hideTopbarInFullscreen = (): boolean | null => {
    const v = session()?.hideTopbarInFullscreen;
    return typeof v === "boolean" ? v : null;
  };

  const showHiddenCodeSections = (): boolean => {
    const v = session()?.showHiddenCodeSections;
    return typeof v === "boolean" ? v : false;
  };

  const showAdvanced = (): boolean => {
    const v = session()?.showAdvanced;
    return typeof v === "boolean" ? v : false;
  };

  const showContributing = (): boolean => {
    const v = session()?.showContributing;
    return typeof v === "boolean" ? v : false;
  };

  return (
    <UserDataContext.Provider
      value={{
        session,
        effectiveTheme,
        themeKind,
        setOptimisticSession,
        favoriteLight,
        favoriteDark,
        tabSize,
        showMarkdownCopy,
        hideTopbarInFullscreen,
        showHiddenCodeSections,
        showAdvanced,
        showContributing,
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
  setOptimisticSession: (patch: SessionPatch) => void;
  favoriteLight: () => string | null;
  favoriteDark: () => string | null;
} {
  const {
    effectiveTheme,
    themeKind,
    setOptimisticSession,
    favoriteLight,
    favoriteDark,
  } = useUserData();
  return {
    effectiveTheme,
    themeKind,
    setOptimisticSession,
    favoriteLight,
    favoriteDark,
  };
}

/** Narrow hook for non-theme callers that just need the override setter. */
export function useSessionMutable(): (patch: SessionPatch) => void {
  return useUserData().setOptimisticSession;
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

export function useShowHiddenCodeSections(): () => boolean {
  return useUserData().showHiddenCodeSections;
}

export function useShowAdvanced(): () => boolean {
  return useUserData().showAdvanced;
}

export function useShowContributing(): () => boolean {
  return useUserData().showContributing;
}
