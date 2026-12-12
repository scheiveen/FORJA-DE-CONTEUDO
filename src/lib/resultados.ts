// Resultados: ranking por views, mediana por formato e destaque acima de 2× a mediana.
// Só usa o que já está em piece_metrics; views da peça = soma das plataformas.

export type Category = "reel" | "carrossel" | "teste" | "short";
export const CATEGORIES: { value: Category; label: string }[] = [
  { value: "reel", label: "Reel" },
  { value: "carrossel", label: "Carrossel" },
  { value: "teste", label: "Teste" },
  { value: "short", label: "Short" },
];
export const PERIODS = [7, 14, 30] as const;
export type Period = (typeof PERIODS)[number];
export const HIGHLIGHT_FACTOR = 2;

export function parsePeriod(v: unknown): Period {
  const n = Number(v);
  return (PERIODS as readonly number[]).includes(n) ? (n as Period) : 7;
}

/** Teste = reel em trial; story fica de fora das medianas. */
export function categoryOf(format: string, mode: string): Category | null {
  if (format === "reel") return mode === "trial" ? "teste" : "reel";
  if (format === "carrossel" || format === "short") return format;
  return null;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export type ResultPiece = { id: string; format: string; mode: string; when: string | null; metrics: { views: number | null }[] };

/** Soma das views das plataformas; null se nenhuma métrica tem views. */
export function totalViews(p: Pick<ResultPiece, "metrics">) {
  const v = p.metrics.map((m) => m.views).filter((n): n is number => typeof n === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
}

/** Peças do período, ranking por views, mediana por categoria e quem passou de 2× a mediana. */
export function summarize<T extends ResultPiece>(pieces: T[], days: number, now: Date) {
  const since = now.getTime() - days * 24 * 3600e3;
  const inPeriod = pieces.filter((p) => p.when && Date.parse(p.when) >= since && Date.parse(p.when) <= now.getTime());
  const withViews = inPeriod.map((p) => ({ piece: p, views: totalViews(p), category: categoryOf(p.format, p.mode) }));

  const medians = Object.fromEntries(
    CATEGORIES.map(({ value }) => {
      const list = withViews.filter((r) => r.category === value && r.views !== null).map((r) => r.views!);
      return [value, { median: median(list), count: list.length }];
    }),
  ) as Record<Category, { median: number | null; count: number }>;

  const ranking = withViews
    .filter((r) => r.views !== null)
    .sort((a, b) => b.views! - a.views!)
    .map((r) => {
      const med = r.category ? medians[r.category].median : null;
      // com 1 peça só na categoria a mediana é ela mesma: não destaca
      const ratio = med && r.category && medians[r.category].count > 1 ? r.views! / med : null;
      return { ...r, ratio, highlight: ratio !== null && ratio > HIGHLIGHT_FACTOR };
    });

  return { inPeriod, ranking, medians };
}
