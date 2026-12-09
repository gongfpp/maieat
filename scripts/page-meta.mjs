const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => replacements[character]);
}

export function socialTags(address, title, description, type = "website", locale = "zh_CN") {
  const image = new URL("/social/maieat-card.jpg", address).href;
  const imageAlt = "maieat，maimai 吃分图制作，告诉朋友今天吃什么";
  return [
    ["og:type", type], ["og:site_name", "maieat"], ["og:locale", locale], ["og:url", address],
    ["og:title", title], ["og:description", description], ["og:image", image], ["og:image:type", "image/jpeg"],
    ["og:image:width", "1200"], ["og:image:height", "630"], ["og:image:alt", imageAlt],
    ["twitter:card", "summary_large_image"], ["twitter:title", title], ["twitter:description", description],
    ["twitter:image", image], ["twitter:image:alt", imageAlt],
  ].map(([field, content]) => field.startsWith("og:") ? { property: field, content } : { name: field, content });
}
