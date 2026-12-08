export const siteName = "maieat";
export const siteSlogan = "maimai今天吃什么";
export function siteSloganFor(locale: "zh" | "en" | "ja") {
  return locale === "en" ? "What to play in maimai today" : locale === "ja" ? "今日のmaimai、何を遊ぶ？" : siteSlogan;
}
export const siteUrl = new URL(import.meta.env.VITE_PUBLIC_SITE_URL || "https://maieat.gongfpp.com").origin;
export const siteDomain = new URL(siteUrl).hostname;
export const posterDomain = "maieat.gongfpp.com";
