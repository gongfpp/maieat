// The same colors identify charts in the catalog, drawer, share page and PNG.
const colors = [
  ["#51c888", "#176b42"], ["#edaa38", "#934f09"], ["#fa7187", "#af2e50"],
  ["#8631c8", "#6d28d9"], ["#d4bce9", "#581c87"], ["#72b8f5", "#2463a2"],
] as const;

export function difficultyColors(index: number | null) {
  const [stripe, ink] = colors[index ?? 5] ?? colors[5];
  return { stripe, ink, isRemaster: index === 4 };
}

export function chartStyle(index: number | null) {
  const { stripe, ink } = difficultyColors(index);
  return { "--stripe": stripe, "--difficulty-ink": ink } as React.CSSProperties;
}
