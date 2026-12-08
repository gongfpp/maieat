import type { ChartEntry } from "./catalog";

const jackets = import.meta.glob<string>("./jacket-assets/{cn,jp}/*.webp", {
  eager: true,
  import: "default",
  query: "?url&no-inline",
});

export function jacketUrl({ region, songId }: Pick<ChartEntry, "region" | "songId">): string | undefined {
  return jackets[`./jacket-assets/${region}/${songId}.webp`];
}
