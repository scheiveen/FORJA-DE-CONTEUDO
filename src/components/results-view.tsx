import Link from "next/link";
import { FORMAT_LABEL, PLATFORM_LABEL } from "@/lib/pieces";
import { CATEGORIES, type Leitura, type summarize } from "@/lib/resultados";
import { dayLabel } from "@/lib/time";
import type { Format, Platform } from "@/lib/zernio";
import { Badge, Codigo, Empty, SectionTitle, tableCls, tdCls, thCls } from "./ui";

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

/** Link do post na rede: Instagram primeiro (é a capa que aparece no perfil). */
const netUrl = (urls: Record<string, string>) => urls.instagram ?? Object.values(urls)[0] ?? null;

function Capa({ thumb, className = "" }: { thumb: ResultRow["thumb"]; className?: string }) {
  return (
    <span className={`block overflow-hidden bg-black ${className}`}>
      {thumb?.type === "image" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb.url} alt="" loading="lazy" className="h-full w-full object-cover" />
      )}
      {thumb?.type === "video" && <video src={`${thumb.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />}
    </span>
  );
}

/** Capa no formato do perfil (3:4); abre o post na rede quando há link. */
function Thumb({ thumb, url, small = false }: { thumb: ResultRow["thumb"]; url?: string | null; small?: boolean }) {
  const cls = `aspect-[3/4] shrink-0 ring-1 ring-white/10 ${small ? "w-10 rounded-md" : "w-16 rounded-lg"}`;
  return url ? (
    <a href={url} target="_blank" rel="noreferrer" aria-label="Abrir o post na rede" className="shrink-0">
      <Capa thumb={thumb} className={cls} />
    </a>
  ) : (
    <Capa thumb={thumb} className={cls} />
  );
}

/** Grade como no perfil: posts do período por data (12 no celular, 16 no desktop), capa 3:4 e views em cima. */
function GradePerfil({ rows }: { rows: { piece: ResultRow; views: number | null }[] }) {
  const grid = [...rows].sort((a, b) => Date.parse(b.piece.when ?? "") - Date.parse(a.piece.when ?? "")).slice(0, 16);
  return (
    <ul className="grid grid-cols-3 gap-0.5 overflow-hidden rounded-xl sm:grid-cols-4 lg:grid-cols-8">
      {grid.map(({ piece, views }, i) => {
        const url = netUrl(piece.urls);
        const inner = (
          <>
            <Capa thumb={piece.thumb} className="aspect-[3/4] w-full" />
            <span className={`pointer-events-none absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${piece.mode === "trial" ? "bg-[#FFD33F] text-black" : "bg-black/60 text-white"}`}>{modoLabel(piece.mode)}</span>
            <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/75 to-transparent px-2 pb-1.5 pt-6 text-xs font-semibold text-white">
              <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5 fill-current">
                <path d="M8 5v14l11-7z" />
              </svg>
              <span className="tabular">{fmtNum(views)}</span>
            </span>
          </>
        );
        return (
          <li key={piece.id} className={`relative min-w-0 ${i >= 12 ? "hidden lg:block" : ""}`}>
            {url ? (
              <a href={url} target="_blank" rel="noreferrer" title={piece.title} className="block">
                {inner}
              </a>
            ) : (
              <Link href={`/pecas/${piece.id}`} title={piece.title} className="block">
                {inner}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const h2 = "mb-3";

/** trial = reel de teste (só para quem não segue); o resto vai para o feed. */
const modoLabel = (mode: string) => (mode === "trial" ? "Teste" : "Feed");

export function ResultsView({ summary, days }: { summary: ReturnType<typeof summarize<ResultRow>>; days: number }) {
  const { ranking, medians, semMetricas, pares } = summary;
  const catLabel = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]));

  const total = ranking.reduce((a, r) => a + (r.views ?? 0), 0);
  const top = ranking[0];
  const semConversa = ranking.length > 0 && ranking.every((r) => !sum(r.piece.metrics, (m) => m.comments) && !sum(r.piece.metrics, (m) => m.saves));

  return (
    <div className="space-y-7">
      {ranking.length > 0 && (
        <section className="glass flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:gap-8 lg:p-5" aria-label="Resumo do período">
          <div className="shrink-0">
            <span className="tabular block text-[32px] font-semibold leading-tight">{fmtNum(total)}</span>
            <span className="text-sm text-stone-400">
              views em {ranking.length} post{ranking.length === 1 ? "" : "s"}
            </span>
          </div>
          <ul className="min-w-0 space-y-1.5 text-[15px] leading-normal lg:border-l lg:border-white/[0.08] lg:pl-8">
            {top && total > 0 && (
              <li>
                <strong className="font-semibold">
                  {top.piece.codigo} fez {fmtRatio(((top.views ?? 0) / total) * 100)}% das views do período
                </strong>{" "}
                <span className="text-stone-400">
                  ({fmtNum(top.views)}
                  {top.ratio ? `, ${fmtRatio(top.ratio)}× a mediana do ${catLabel[top.category!] ?? "formato"}` : ""}).
                </span>
              </li>
            )}
            {semConversa && (
              <li>
                <strong className="font-semibold">Nenhum post teve comentário nem salvamento.</strong>
              </li>
            )}
            {semMetricas.length > 0 && (
              <li className="text-stone-400">
                {semMetricas.length} publicado{semMetricas.length === 1 ? "" : "s"} ainda sem métrica.
              </li>
            )}
          </ul>
        </section>
      )}

      {ranking.length > 0 && (
        <section>
          <SectionTitle className={h2}>Como está no perfil</SectionTitle>
          <GradePerfil rows={ranking} />
        </section>
      )}

      <section>
        <SectionTitle className={h2}>Mediana de views por formato · {days} dias</SectionTitle>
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

      {(pares.length > 0 || semMetricas.length > 0) && (
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-2 lg:gap-4">
      {pares.length > 0 && (
        <section>
          <SectionTitle className={h2}>Teste × Feed · mesmo vídeo</SectionTitle>
          <ul className="grid grid-cols-1 gap-2">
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

      {semMetricas.length > 0 && (
        <section>
          <SectionTitle className={h2}>Sem métricas ainda · {semMetricas.length}</SectionTitle>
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
      )}

      <section>
        <SectionTitle className={h2}>Ranking por views · {days} dias</SectionTitle>
        {ranking.length === 0 ? (
          <Empty>Nenhum post com views neste período.</Empty>
        ) : (
          <>
          <ol className="space-y-2 lg:hidden">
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
                    <Thumb thumb={p.thumb} url={netUrl(p.urls)} />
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
                        <Badge tone={p.mode === "trial" ? "orange" : "stone"}>{modoLabel(p.mode)}</Badge>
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
          <div className="glass hidden overflow-x-auto lg:block">
            <table className={`${tableCls} tabular`}>
              <thead>
                <tr>
                  {(
                    [
                      ["#", "w-8"],
                      ["Peça", ""],
                      ["Formato", "w-24"],
                      ["Publicado", "w-24 hidden 2xl:table-cell"],
                      ["Views", "w-20"],
                      ["Alcance", "w-20"],
                      ["Coment.", "w-20"],
                      ["Salv.", "w-16"],
                      ["Compart.", "w-24 hidden 2xl:table-cell"],
                      ["Tempo", "w-16"],
                      ["× med.", "w-20"],
                    ] as const
                  ).map(([h, w], i) => (
                    <th key={h} scope="col" className={`${thCls} !px-3 ${w} ${i >= 4 ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ranking.map((r, i) => {
                  const p = r.piece;
                  const url = Object.values(p.urls)[0];
                  const cell = `${tdCls} !px-3`;
                  return (
                    <tr key={p.id} className="hover:bg-white/[0.03]">
                      <td className={`${cell} text-stone-500`}>{i + 1}</td>
                      <th scope="row" className={`${cell} font-normal`}>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Thumb thumb={p.thumb} url={netUrl(p.urls)} small />
                          <span className="min-w-0">
                            {url ? (
                              <a href={url} target="_blank" rel="noreferrer" className="block truncate text-stone-100 hover:underline">
                                <Codigo c={p.codigo} />
                                {p.title}
                              </a>
                            ) : (
                              <Link href={`/pecas/${p.id}`} className="block truncate text-stone-100 hover:underline">
                                <Codigo c={p.codigo} />
                                {p.title}
                              </Link>
                            )}
                            <span className="mt-0.5 block truncate text-[11px] text-stone-500">{[modoLabel(p.mode), p.leitura, p.origem === "zernio" ? "Zernio" : null, p.spaceName, p.when ? dayLabel(p.when, p.tz) : null].filter(Boolean).join(" · ")}</span>
                          </span>
                        </span>
                      </th>
                      <td className={`${cell} whitespace-nowrap text-stone-300`}>{r.category ? catLabel[r.category] : (FORMAT_LABEL[p.format as Format] ?? p.format)}</td>
                      <td className={`${cell} hidden whitespace-nowrap text-stone-400 2xl:table-cell`}>{p.when ? dayLabel(p.when, p.tz) : "—"}</td>
                      <td className={`${cell} text-right font-semibold`}>{fmtNum(r.views)}</td>
                      <td className={`${cell} text-right text-stone-300`}>{fmtNum(sum(p.metrics, (m) => m.reach))}</td>
                      <td className={`${cell} text-right text-stone-300`}>{fmtNum(sum(p.metrics, (m) => m.comments))}</td>
                      <td className={`${cell} text-right text-stone-300`}>{fmtNum(sum(p.metrics, (m) => m.saves))}</td>
                      <td className={`${cell} hidden text-right text-stone-300 2xl:table-cell`}>{fmtNum(sum(p.metrics, (m) => m.shares))}</td>
                      <td className={`${cell} text-right text-stone-300`}>{seconds(watch(p.metrics))}</td>
                      <td className={`${cell} text-right`}>
                        {r.ratio === null || r.ratio === undefined ? (
                          <span className="text-stone-500">—</span>
                        ) : (
                          <span className={`inline-flex h-6 items-center rounded-full px-2 text-xs font-bold ${r.highlight ? "bg-[#22C55E]/15 text-[#4ADE80]" : r.low ? "bg-[#F04848]/15 text-[#FF8A8A]" : "text-stone-300"}`}>{fmtRatio(r.ratio)}×</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
        <p className="mt-2 text-xs text-stone-500">
          Views somam Instagram e YouTube, na leitura mais recente (48h ou 7d depois de publicar). Os selos e a coluna “× med.” comparam com a mediana do mesmo formato, quando ele tem 2 posts ou mais no período.
        </p>
      </section>

    </div>
  );
}
