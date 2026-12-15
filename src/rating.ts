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

export type FullCombo = "fc" | "fcp" | "ap" | "app";

const fcRanks: Record<FullCombo, number> = { fc: 1, fcp: 2, ap: 3, app: 4 };

export function normalizeFc(value: unknown): FullCombo | undefined {
  if (typeof value !== "string") return undefined;
  const key = value.trim().toLowerCase();
  if (key === "fc") return "fc";
  if (key === "fcp" || key === "fc+") return "fcp";
  if (key === "ap") return "ap";
  if (key === "app" || key === "ap+") return "app";
  return undefined;
}

export function fcRank(fc?: FullCombo | null): number {
  return fc ? fcRanks[fc] : 0;
}

export function fcLabel(fc?: FullCombo | null): string {
  if (fc === "app") return "AP+";
  if (fc === "ap") return "AP";
  if (fc === "fcp") return "FC+";
  if (fc === "fc") return "FC";
  return "";
}

/** 舞萌DX 2027 (CiRCLE+) 起，AP / AP+ 单曲 DX Rating 额外 +1 */
export function apBonus(fc?: FullCombo | null): number {
  return fc === "ap" || fc === "app" ? 1 : 0;
}

export function achievementRank(achievement: number): string {
  for (const tier of rankThresholds) {
    if (achievement >= tier.min) return tier.label;
  }
  return "D";
}

export function chartRating(constant: number | null, achievement: number, fc?: FullCombo | null): number | null {
  if (constant === null || !Number.isFinite(achievement) || achievement < 0) return null;
  const factor = rankThresholds.find((tier) => achievement >= tier.min)?.factor ?? 0;
  if (!factor) return 0;
  const c10 = Math.round(constant * 10);
  const f10 = Math.round(factor * 10);
  const a10000 = Math.min(Math.round(achievement * 10000), 1_005_000);
  return Math.floor((c10 * f10 * a10000) / 100_000_000) + apBonus(fc);
}

export function targetRatings(constant: number | null): { ap: number; sssPlus: number; sss: number } | null {
  if (constant === null) return null;
  const sssPlus = chartRating(constant, 100.5);
  const sss = chartRating(constant, 100.0);
  if (sssPlus === null || sss === null) return null;
  return { ap: sssPlus + 1, sssPlus, sss };
}
