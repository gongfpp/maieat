// The same colors identify charts in the catalog, drawer, share page and PNG.
const colors = [
  ["#51c888", "#176b42"], ["#edaa38", "#934f09"], ["#fa7187", "#af2e50"],
  ["#ae81ed", "#6737ab"], ["#d0a9fc", "#7541b4"], ["#72b8f5", "#2463a2"],
] as const;

export function difficultyColors(index: number | null) {
  const [stripe, ink] = colors[index ?? 5] ?? colors[5];
  return { stripe, ink };
}

export function chartStyle(index: number | null) {
  const { stripe, ink } = difficultyColors(index);
  return { "--stripe": stripe, "--difficulty-ink": ink } as React.CSSProperties;
}
