import Link from "next/link";
import { FORMAT_LABEL, PLATFORM_LABEL } from "@/lib/pieces";
import { CATEGORIES, type Leitura, type summarize } from "@/lib/resultados";
import { dayLabel } from "@/lib/time";
import type { Format, Platform } from "@/lib/zernio";
import { Badge, Codigo, Empty } from "./ui";

export type ResultMetric = {
  platform: string;
  leitura?: string | null;
  lido_em?: string | null;
  views: number | null;
  reach: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  likes: number | null;
  avg_watch_seconds: number | null;
};

export type ResultRow = {
  id: string;
  title: string;
  codigo: string;
  format: string;
  mode: string;
  origem: string;
  when: string | null;
  spaceName: string | null;
  tz: string;
  urls: Record<string, string>;
  thumb: { url: string; type: "image" | "video" } | null;
  leitura: Leitura | null; // selo: leitura mais recente
  videoKeys: string[];
  metrics: ResultMetric[]; // só a leitura mais recente de cada plataforma
};

export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? "—" : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(n));
const fmtRatio = (r: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(r);
const seconds = (s: number | null) => (s !== null ? `${String(s).replace(".", ",")}s` : "—");

const sum = (list: ResultMetric[], f: (m: ResultMetric) => number | null) => {
  const v = list.map(f).filter((n): n is number => typeof n === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};
/** Tempo médio: o do Instagram (reel) ou, sem ele, o maior que houver. */
const watch = (list: ResultMetric[]) => {
  const v = list.map((m) => m.avg_watch_seconds).filter((n): n is number => typeof n === "number");
  return list.find((m) => m.platform === "instagram" && m.avg_watch_seconds !== null)?.avg_watch_seconds ?? (v.length ? Math.max(...v) : null);
};

function Thumb({ thumb }: { thumb: ResultRow["thumb"] }) {
  return (
    <span className="block aspect-[9/16] w-12 shrink-0 overflow-hidden rounded-lg bg-black ring-1 ring-white/10">
      {thumb?.type === "image" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb.url} alt="" loading="lazy" className="h-full w-full object-cover" />
      )}
      {thumb?.type === "video" && <video src={`${thumb.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />}
    </span>
  );
}

const h2 = "mb-2 text-sm font-semibold uppercase tracking-wide text-stone-400";

export function ResultsView({ summary, days }: { summary: ReturnType<typeof summarize<ResultRow>>; days: number }) {
  const { ranking, medians, semMetricas, pares } = summary;
  const catLabel = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]));

  return (
    <div className="space-y-6">
      <section>
        <h2 className={h2}>Mediana de views por formato · {days} dias</h2>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {CATEGORIES.map(({ value, label }) => (
            <div key={value} className="glass min-w-0 rounded-[18px] px-3 py-2">
              <dt className="truncate text-xs uppercase tracking-wide text-stone-400">{label}</dt>
              <dd className="tabular text-lg font-semibold">{fmtNum(medians[value].median)}</dd>
              <dd className="text-xs text-stone-500">
                {medians[value].count} post{medians[value].count === 1 ? "" : "s"}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {pares.length > 0 && (
        <section>
          <h2 className={h2}>Teste × Feed · mesmo vídeo</h2>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {pares.map(({ teste, feed }) => {
              const max = Math.max(teste.views, feed.views, 1);
              return (
                <li key={`${teste.piece.id}-${feed.piece.id}`} className="glass min-w-0 space-y-2 p-3">
                  <p className="truncate text-sm font-semibold">{feed.piece.title}</p>
                  {(
                    [
                      ["Teste", teste],
                      ["Feed", feed],
                    ] as const
                  ).map(([label, side]) => (
                    <Link key={label} href={`/pecas/${side.piece.id}`} className="flex min-h-8 items-center gap-2 text-sm">
                      <span className="w-11 shrink-0 text-xs text-stone-400">{label}</span>
                      <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
                        <span className={`block h-full rounded-full ${label === "Feed" ? "bg-accent-400" : "bg-warn"}`} style={{ width: `${Math.max(2, (side.views / max) * 100)}%` }} />
                      </span>
                      <span className="tabular w-16 shrink-0 text-right font-semibold">{fmtNum(side.views)}</span>
                    </Link>
                  ))}
                  <p className="text-xs text-stone-500">
                    {feed.views >= teste.views ? "Feed" : "Teste"} fez {fmtRatio(Math.max(feed.views, teste.views) / Math.max(1, Math.min(feed.views, teste.views)))}× as views do {feed.views >= teste.views ? "teste" : "feed"}.
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <h2 className={h2}>Ranking por views · {days} dias</h2>
        {ranking.length === 0 ? (
          <Empty>Nenhum post com views neste período.</Empty>
        ) : (
          <ol className="space-y-2">
            {ranking.map((r, i) => {
              const p = r.piece;
              const stats: [string, string][] = [
                ["Alcance", fmtNum(sum(p.metrics, (m) => m.reach))],
                ["Coment.", fmtNum(sum(p.metrics, (m) => m.comments))],
                ["Salvam.", fmtNum(sum(p.metrics, (m) => m.saves))],
                ["Compart.", fmtNum(sum(p.metrics, (m) => m.shares))],
                ["Tempo médio", seconds(watch(p.metrics))],
              ];
              return (
                <li key={p.id} className="glass min-w-0 p-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="tabular w-5 shrink-0 pt-0.5 text-right text-sm text-stone-500">{i + 1}</span>
                    <Thumb thumb={p.thumb} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <Link href={`/pecas/${p.id}`} className="line-clamp-2 min-w-0 break-words text-[15px] font-semibold leading-snug">
                          <Codigo c={p.codigo} />
                          {p.title}
                        </Link>
                        <span className="shrink-0 text-right">
                          <span className="tabular block text-lg font-semibold leading-tight">{fmtNum(r.views)}</span>
                          <span className="block text-[10px] uppercase tracking-wide text-stone-500">views</span>
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge tone="sky">{r.category ? catLabel[r.category] : (FORMAT_LABEL[p.format as Format] ?? p.format)}</Badge>
                        {r.highlight && <Badge tone="green">{fmtRatio(r.ratio!)}× a mediana</Badge>}
                        {r.low && <Badge tone="red">abaixo de metade da mediana</Badge>}
                        {p.leitura && <Badge>{p.leitura}</Badge>}
                        {p.origem === "zernio" && <Badge>Zernio</Badge>}
                        <span className="text-xs text-stone-500">
                          {p.when ? dayLabel(p.when, p.tz) : ""}
                          {p.spaceName ? ` · ${p.spaceName}` : ""}
                        </span>
                      </div>
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-x-2 gap-y-2 border-t border-white/5 pt-2.5 sm:grid-cols-5">
                    {stats.map(([k, v]) => (
                      <div key={k} className="min-w-0">
                        <dt className="truncate text-[10px] uppercase tracking-wide text-stone-500">{k}</dt>
                        <dd className="tabular text-sm font-semibold">{v}</dd>
                      </div>
                    ))}
                    <div className="col-span-3 flex min-w-0 flex-wrap items-end gap-x-4 sm:col-span-5">
                      {Object.entries(p.urls).map(([pl, url]) => (
                        <a key={pl} href={url} target="_blank" rel="noreferrer" className="flex min-h-9 items-center text-sm text-accent-300 underline underline-offset-2">
                          Abrir no {PLATFORM_LABEL[pl as Platform] ?? pl}
                        </a>
                      ))}
                    </div>
                  </dl>
                </li>
              );
            })}
          </ol>
        )}
        <p className="mt-2 text-xs text-stone-500">
          Views somam Instagram e YouTube, na leitura mais recente (48h ou 7d depois de publicar). Os selos comparam com a mediana do mesmo formato, quando ele tem 2 posts ou mais no período.
        </p>
      </section>

      {semMetricas.length > 0 && (
        <section>
          <h2 className={h2}>Sem métricas ainda · {semMetricas.length}</h2>
          <ul className="glass divide-y divide-white/5">
            {semMetricas.map((p) => (
              <li key={p.id}>
                <Link href={`/pecas/${p.id}`} className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    <Codigo c={p.codigo} />
                    {p.title}
                  </span>
                  <span className="shrink-0 text-xs text-stone-500">{p.when ? dayLabel(p.when, p.tz) : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-stone-500">A primeira leitura chega 48h depois de publicar.</p>
        </section>
      )}
    </div>
  );
}
