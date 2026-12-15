import type { ChartEntry, Region } from "./catalog";

const indexes: Partial<Record<Region, Record<string, string>>> = {};
const pending = new Map<Region, Promise<void>>();

export function loadJackets(region: Region) {
  const existing = pending.get(region);
  if (existing) return existing;
  const request = (region === "cn" ? import("./jackets-cn") : import("./jackets-jp"))
    .then(module => { indexes[region] = module.default; })
    .catch(() => { pending.delete(region); }); // Keep the catalog usable if artwork is offline.
  pending.set(region, request);
  return request;
}

export function jacketUrl({ region, songId }: Pick<ChartEntry, "region" | "songId">): string | undefined {
  const index = indexes[region];
  if (!index || !Object.hasOwn(index, songId)) return undefined;
  return import.meta.env.DEV
    ? `/src/jacket-assets/${region}/${songId}.webp`
    : `/assets/jackets/${index[songId]}.webp`;
}
