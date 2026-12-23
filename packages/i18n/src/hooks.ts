// The one access pattern for current locale inside Solid components.
// All three return functions, not raw values, so they read at call
// time inside JSX / effects - each navigation re-renders the tree and
// the fresh read picks up the new locale. Paraglide's own runtime
// already does the resolution (URL / cookie / preferred / base); we
// just dress it in a hook-shaped API so grep confirms a component is
// going through the single resolver.

import type { Accessor } from "solid-js";
import {
  getLocale as paraglideGetLocale,
  setLocale as paraglideSetLocale,
  localizeHref as paraglideLocalizeHref,
  type Locale,
} from "./generated/runtime.js";

export function useLocale(): Accessor<Locale> {
  return () => paraglideGetLocale();
}

export function useLocalizedHref(): (path: string) => string {
  const locale = useLocale();
  return (path) => paraglideLocalizeHref(path, { locale: locale() });
}

export function useLocaleSwitcher(): (next: Locale) => void {
  return (next) => paraglideSetLocale(next);
}
