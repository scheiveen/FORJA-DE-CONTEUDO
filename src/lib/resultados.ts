// Resultados: ranking por views, mediana por formato, selos (2× a mediana / abaixo de metade) e Teste × Feed.
// Só usa o que já está em piece_metrics; views da peça = soma das plataformas, na leitura mais recente de cada uma.

export type Category = "reel" | "teste" | "carrossel" | "post" | "short";
export const CATEGORIES: { value: Category; label: string }[] = [
  { value: "reel", label: "Reel feed" },
  { value: "teste", label: "Reel teste" },
  { value: "carrossel", label: "Carrossel" },
  { value: "post", label: "Post" },
  { value: "short", label: "Short" },
];
export const PERIODS = [7, 14, 30] as const;
export type Period = (typeof PERIODS)[number];
export const HIGHLIGHT_FACTOR = 2;
export const LOW_FACTOR = 0.5;

export function parsePeriod(v: unknown): Period {
  const n = Number(v);
  return (PERIODS as readonly number[]).includes(n) ? (n as Period) : 7;
}

export const ORIGENS = ["forja", "zernio"] as const;
export type Origem = (typeof ORIGENS)[number];
/** Filtro de origem da URL: null = todas. */
export const parseOrigem = (v: unknown): Origem | null => ((ORIGENS as readonly unknown[]).includes(v) ? (v as Origem) : null);

// ---------------------------------------------------------------- leituras (48h e 7 dias)

export type Leitura = "48h" | "7d";
export const LEITURA_MS: Record<Leitura, number> = { "48h": 48 * 3600e3, "7d": 7 * 24 * 3600e3 };
export const isLeitura = (v: unknown): v is Leitura => v === "48h" || v === "7d";

/** Qual leitura gravar agora para uma plataforma: 7d a partir de 7 dias, 48h entre 48h e 7 dias; null se já tem ou é cedo. */
export function leituraPendente(ageMs: number, have: string[]): Leitura | null {
  if (ageMs >= LEITURA_MS["7d"]) return have.includes("7d") ? null : "7d";
  if (ageMs >= LEITURA_MS["48h"]) return have.includes("48h") ? null : "48h";
  return null;
}

/** Leitura mais recente de cada plataforma (por lido_em). */
export function latestReadings<M extends { platform: string; lido_em?: string | null }>(metrics: M[]): M[] {
  const by = new Map<string, M>();
  for (const m of metrics) {
    const cur = by.get(m.platform);
    if (!cur || (Date.parse(m.lido_em ?? "") || 0) > (Date.parse(cur.lido_em ?? "") || 0)) by.set(m.platform, m);
  }
  return [...by.values()];
}

/** Selo da peça: "7d" só quando todas as plataformas já têm a leitura de 7 dias. */
export function leituraLabel(metrics: { leitura?: string | null }[]): Leitura | null {
  if (!metrics.length) return null;
  return metrics.every((m) => m.leitura === "7d") ? "7d" : "48h";
}

// ---------------------------------------------------------------- categorias e ranking

/** Teste = reel em trial; story fica de fora das medianas. */
export function categoryOf(format: string, mode: string): Category | null {
  if (format === "reel") return mode === "trial" ? "teste" : "reel";
  if (format === "carrossel" || format === "short" || format === "post") return format;
  return null;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export type ResultPiece = { id: string; format: string; mode: string; when: string | null; metrics: { views: number | null }[]; videoKeys?: string[] };

/** Soma das views das plataformas; null se nenhuma métrica tem views. */
export function totalViews(p: Pick<ResultPiece, "metrics">) {
  const v = p.metrics.map((m) => m.views).filter((n): n is number => typeof n === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
}

/** Chaves para reconhecer o mesmo vídeo em duas peças: a URL do primeiro vídeo e a legenda inteira (o Zernio troca a URL a cada envio). */
export function videoKeysOf(media: { url: string; type?: string }[], caption: string | null | undefined): string[] {
  const video = media.find((m) => m.type === "video")?.url;
  const text = (caption ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  return [video ? `v:${video.split(/[?#]/)[0]}` : null, text.length >= 20 ? `c:${text}` : null].filter((k): k is string => !!k);
}

/** Mesmo vídeo publicado como Teste e no Feed: um par por vídeo, com a peça de mais views de cada lado. */
export function testeVsFeed<T extends ResultPiece>(pieces: T[]) {
  type Side = { piece: T; views: number };
  const groups: { teste: Side[]; feed: Side[] }[] = [];
  const groupOf = new Map<string, number>();
  for (const p of pieces) {
    const keys = p.videoKeys ?? [];
    const views = totalViews(p);
    if (p.format !== "reel" || !keys.length || views === null) continue;
    let g = keys.map((k) => groupOf.get(k)).find((i) => i !== undefined);
    if (g === undefined) g = groups.push({ teste: [], feed: [] }) - 1;
    for (const k of keys) if (!groupOf.has(k)) groupOf.set(k, g);
    groups[g][p.mode === "trial" ? "teste" : "feed"].push({ piece: p, views });
  }
  const best = (l: Side[]) => [...l].sort((a, b) => b.views - a.views)[0];
  return groups
    .filter((g) => g.teste.length && g.feed.length)
    .map((g) => ({ teste: best(g.teste), feed: best(g.feed) }))
    .sort((a, b) => b.feed.views + b.teste.views - (a.feed.views + a.teste.views));
}

/** Peças do período, ranking por views, mediana por categoria e quem passou de 2× (ou ficou abaixo de metade) da mediana. */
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
      return { ...r, ratio, highlight: ratio !== null && ratio >= HIGHLIGHT_FACTOR, low: ratio !== null && ratio < LOW_FACTOR };
    });

  return { inPeriod, ranking, medians, semMetricas: withViews.filter((r) => r.views === null).map((r) => r.piece), pares: testeVsFeed(inPeriod) };
}
