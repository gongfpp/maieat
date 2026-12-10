const rankThresholds: readonly { min: number; factor: number; label: string }[] = [
  { min: 100.5, factor: 22.4, label: "SSS+" },
  { min: 100.4999, factor: 22.2, label: "SSS" },
  { min: 100.0, factor: 21.6, label: "SSS" },
  { min: 99.9999, factor: 21.4, label: "SS+" },
  { min: 99.5, factor: 21.1, label: "SS+" },
  { min: 99.0, factor: 20.8, label: "SS" },
  { min: 98.9999, factor: 20.6, label: "S+" },
  { min: 98.0, factor: 20.3, label: "S+" },
  { min: 97.0, factor: 20.0, label: "S" },
  { min: 96.9999, factor: 17.6, label: "AAA" },
  { min: 94.0, factor: 16.8, label: "AAA" },
  { min: 90.0, factor: 15.2, label: "AA" },
  { min: 80.0, factor: 13.6, label: "A" },
  { min: 79.9999, factor: 12.8, label: "BBB" },
  { min: 75.0, factor: 12.0, label: "BBB" },
  { min: 70.0, factor: 11.2, label: "BB" },
  { min: 60.0, factor: 9.6, label: "B" },
  { min: 50.0, factor: 8.0, label: "C" },
  { min: 40.0, factor: 6.4, label: "D" },
  { min: 30.0, factor: 4.8, label: "D" },
  { min: 20.0, factor: 3.2, label: "D" },
  { min: 10.0, factor: 1.6, label: "D" },
];

export function achievementRank(achievement: number): string {
  for (const tier of rankThresholds) {
    if (achievement >= tier.min) return tier.label;
  }
  return "D";
}

export function chartRating(constant: number | null, achievement: number): number | null {
  if (constant === null || !Number.isFinite(achievement) || achievement < 0) return null;
  const factor = rankThresholds.find((tier) => achievement >= tier.min)?.factor ?? 0;
  if (!factor) return 0;
  const c10 = Math.round(constant * 10);
  const f10 = Math.round(factor * 10);
  const a10000 = Math.min(Math.round(achievement * 10000), 1_005_000);
  return Math.floor((c10 * f10 * a10000) / 100_000_000);
}

export function targetRatings(constant: number | null): { sssPlus: number; sss: number } | null {
  if (constant === null) return null;
  const sssPlus = chartRating(constant, 100.5);
  const sss = chartRating(constant, 100.0);
  if (sssPlus === null || sss === null) return null;
  return { sssPlus, sss };
}
