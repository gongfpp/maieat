import type { CollectionEntry } from "./collection";
import { api } from "./service";

export interface ShareRecord { id: string; createdAt: string }
const linksKey = "maipick.share-links.v1";

export function rememberedLinks(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(linksKey) ?? "{}") ?? {}; }
  catch { return {}; }
}

function rememberLinks(links: Record<string, string>) {
  try { localStorage.setItem(linksKey, JSON.stringify(links)); }
  catch { /* The open panel still has the link. */ }
}

import { locale } from "./i18n";

export async function publishShare(entries: CollectionEntry[]) {
  const { id, token, createdAt, shareOrigin } = await api<ShareRecord & { token: string; shareOrigin: string | null }>(
    "shares", "POST", { entries },
  );
  const path = locale === "zh" ? `/s/${token}` : `/s/${token}?lang=${locale}`;
  const url = new URL(path, shareOrigin ?? location.origin).href;
  rememberLinks({ ...rememberedLinks(), [id]: url });
  return { id, createdAt, url };
}

export function forgetShare(id: string) {
  const links = rememberedLinks();
  delete links[id];
  rememberLinks(links);
}
