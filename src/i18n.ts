import { localeMeta, messages } from "./locales";
import type { Locale } from "./locales";

declare global {
  interface Window {
    __APP_LOCALE__?: string;
  }
}

function detectLocale(): Locale {
  const forced = typeof window === "undefined" ? undefined : window.__APP_LOCALE__;
  if (forced === "en" || forced === "ja" || forced === "zh") return forced;
  if (typeof window === "undefined") return "zh";
  if (/^\/en(?:\/|$)/.test(location.pathname)) return "en";
  if (/^\/ja(?:\/|$)/.test(location.pathname)) return "ja";
  const requested = new URLSearchParams(location.search).get("lang");
  return requested === "en" || requested === "ja" ? requested : "zh";
}

export const locale: Locale = detectLocale();
export const isDefaultLocale = locale === "zh";

export function t(key: string, values: Record<string, string | number> = {}) {
  const template = messages[locale][key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? `{${name}}`));
}

export function localePath(target: Locale, search = "") {
  return localeMeta[target].homePath + search;
}

export { localeMeta };
export type { Locale };
