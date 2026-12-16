import type { CollectionEntry } from "./collection";
import { locale } from "./i18n";
import { api } from "./service";

export interface ShareRecord { id: string; createdAt: string }
const linksKey = "maipick.share-links.v1";
const posterQrKey = "maipick.poster-qr.v1";
const posterQrMemory = new Map<string, string>();
const posterQrPending = new Map<string, Promise<string | undefined>>();

export function rememberedLinks(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(linksKey) ?? "{}") ?? {}; }
  catch { return {}; }
}

function rememberLinks(links: Record<string, string>) {
  try { localStorage.setItem(linksKey, JSON.stringify(links)); }
  catch { /* The open panel still has the link. */ }
}

function readPosterQrCache(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(posterQrKey) ?? "{}") ?? {}; }
  catch { return {}; }
}

function writePosterQrCache(signature: string, url: string) {
  posterQrMemory.set(signature, url);
  try {
    const current = readPosterQrCache();
    const keys = Object.keys(current);
    if (keys.length >= 20) delete current[keys[0]];
    current[signature] = url;
    localStorage.setItem(posterQrKey, JSON.stringify(current));
  } catch { /* In-memory cache still holds the link. */ }
}

export function posterShareSignature(entries: CollectionEntry[]): string {
  return JSON.stringify([
    locale,
    entries.map((entry) => [entry.key, entry.comment, entry.tags]),
  ]);
}

function buildShareUrl(token: string, shareOrigin: string | null): string {
  const path = locale === "zh" ? `/s/${token}` : `/s/${token}?lang=${locale}`;
  return new URL(path, shareOrigin ?? location.origin).href;
}

export async function publishShare(entries: CollectionEntry[]) {
  const { id, token, createdAt, shareOrigin } = await api<ShareRecord & { token: string; shareOrigin: string | null }>(
    "shares", "POST", { entries },
  );
  const url = buildShareUrl(token, shareOrigin);
  rememberLinks({ ...rememberedLinks(), [id]: url });
  return { id, createdAt, url };
}

/**
 * Resolve (or create once and cache) a read-only share URL for the poster QR code.
 * Cached separately from SharePanel's manual links so toggling poster options reuses
 * the exact same /s/<token> URL without creating duplicate shares.
 */
export async function ensurePosterShareUrl(entries: CollectionEntry[]): Promise<string | undefined> {
  if (!entries.length) return undefined;
  const sig = posterShareSignature(entries);
  const mem = posterQrMemory.get(sig);
  if (mem) return mem;
  const stored = readPosterQrCache()[sig];
  if (stored) {
    posterQrMemory.set(sig, stored);
    return stored;
  }
  const inflight = posterQrPending.get(sig);
  if (inflight) return inflight;

  const task = api<ShareRecord & { token: string; shareOrigin: string | null }>(
    "shares", "POST", { entries },
  ).then(({ token, shareOrigin }) => {
    const url = buildShareUrl(token, shareOrigin);
    writePosterQrCache(sig, url);
    return url;
  }).catch(() => undefined).finally(() => {
    posterQrPending.delete(sig);
  });
  posterQrPending.set(sig, task);
  return task;
}

export function forgetShare(id: string) {
  const links = rememberedLinks();
  delete links[id];
  rememberLinks(links);
}
