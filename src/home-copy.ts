import { homeCopies, localeMeta } from "./locales";
import type { Locale } from "./locales";

export function homeCopy(locale: Locale) {
  return homeCopies[locale];
}

export const homeHeading = homeCopies.zh.heading;
export const homeSummary = homeCopies.zh.summary;

export const chartGuidePath = localeMeta.zh.chartGuidePath;
export const importGuidePath = localeMeta.zh.importGuidePath;
export const guideLinks = homeCopies.zh.guides;
export const songCheckLink = homeCopies.zh.lookup;
