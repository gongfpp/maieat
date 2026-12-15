export const siteName = "maieat";
export const siteSlogan = "maimai 吃分图制作，告诉朋友今天吃什么";
export function siteSloganFor(locale: "zh" | "en" | "ja") {
  return locale === "en" ? "Make maimai score-farming posters for friends" : locale === "ja" ? "maimai 稼ぎ譜面画像を作って友だちに共有" : siteSlogan;
}
export const siteUrl = new URL(import.meta.env?.VITE_PUBLIC_SITE_URL || "https://maieat.gongfpp.com").origin;
export const siteDomain = new URL(siteUrl).hostname;
export const posterDomain = "maieat.gongfpp.com";
export const feedbackIssueUrl = "https://github.com/gongfpp/maieat/issues/new";
export const sisterProjectUrl = "https://1pc.gongfpp.com/";
export const feedbackQqGroup = "669444112";
