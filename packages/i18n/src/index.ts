import {
  baseLocale as paraglideBaseLocale,
  locales as paraglideLocales,
  isLocale as paraglideIsLocale,
  type Locale as ParaglideLocale,
} from "./generated/runtime.js";

export const BASE_LOCALE: "en" = paraglideBaseLocale;
export const LOCALES: readonly ["en", "pirate"] = paraglideLocales;

export type Locale = ParaglideLocale;
export const isLocale: (v: unknown) => v is Locale = paraglideIsLocale;
