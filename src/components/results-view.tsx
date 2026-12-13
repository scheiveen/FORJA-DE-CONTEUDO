import Link from "next/link";
import { FORMAT_LABEL, PLATFORM_LABEL } from "@/lib/pieces";
import { CATEGORIES, HIGHLIGHT_FACTOR, type summarize } from "@/lib/resultados";
import { dayLabel } from "@/lib/time";
import type { Format, Platform } from "@/lib/zernio";
import { Badge, Codigo, Empty } from "./ui";

export type ResultRow = {
  id: string;
  title: string;
  codigo: string;
  format: string;
  mode: string;
  when: string | null;
  spaceName: string | null;
  tz: string;
  urls: Record<string, string>;
  metrics: {
    platform: string;
    views: number | null;
    reach: number | null;
    comments: number | null;
    saves: number | null;
    likes: number | null;
    avg_watch_seconds: number | null;
  }[];
};

export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? "—" : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(n));
const fmtRatio = (r: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(r);

const retention = (s: number | null) => (s !== null ? `${String(s).replace(".", ",")}s` : "—");

/** Desktop (≥ 1024px): uma linha por peça e plataforma; colunas fixas, título cortado com reticências. */
function ResultsTable({ rows }: { rows: ResultRow[] }) {
  const cols = ["Views", "Alcance", "Coment.", "Salvam.", "Retenção", "Curtidas"];
  return (
    <table className="hidden w-full table-fixed text-sm lg:table">
      <colgroup>
        <col />
        <col className="w-24" />
        <col className="w-24" />
        {cols.map((c) => (
          <col key={c} className="w-20" />
        ))}
      </colgroup>
      <thead className="text-left text-[11px] uppercase tracking-wide text-stone-400">
        <tr className="border-b border-stone-800">
          <th className="py-2 pr-3 font-medium">Peça</th>
          <th className="py-2 pr-3 font-medium">Data</th>
          <th className="py-2 pr-3 font-medium">Plataforma</th>
          {cols.map((c) => (
            <th key={c} className="py-2 pr-3 text-right font-medium">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-stone-800">
        {rows.flatMap((p) => {
          const lines = p.metrics.length ? p.metrics : [null];
          return lines.map((m, i) => (
            <tr key={p.id + (m?.platform ?? "")} className="align-top">
              <td className="py-2 pr-3">
                {i === 0 && (
                  <>
                    <Link href={`/pecas/${p.id}`} className="block truncate font-medium" title={p.title}>
                      <Codigo c={p.codigo} />
                      <Codigo c={p.codigo} />
              {p.title}
                    </Link>
                    <span className="mt-0.5 flex flex-wrap gap-1">
                      {p.spaceName && <Badge>{p.spaceName}</Badge>}
                      <Badge tone="sky">{FORMAT_LABEL[p.format as Format] ?? p.format}</Badge>
                      {p.mode === "trial" && <Badge tone="orange">Teste</Badge>}
                    </span>
                  </>
                )}
              </td>
              <td className="py-2 pr-3 text-stone-400">{i === 0 && p.when ? dayLabel(p.when, p.tz) : ""}</td>
              <td className="truncate py-2 pr-3">
                {m ? (
                  p.urls[m.platform] ? (
                    <a href={p.urls[m.platform]} target="_blank" rel="noreferrer" className="text-accent-300 underline underline-offset-2">
                      {PLATFORM_LABEL[m.platform as Platform] ?? m.platform}
                    </a>
                  ) : (
                    (PLATFORM_LABEL[m.platform as Platform] ?? m.platform)
                  )
                ) : (
                  <span className="text-stone-500">aguardando</span>
                )}
              </td>
              {(m ? [fmtNum(m.views), fmtNum(m.reach), fmtNum(m.comments), fmtNum(m.saves), retention(m.avg_watch_seconds), fmtNum(m.likes)] : cols.map(() => "—")).map((v, j) => (
                <td key={j} className="truncate py-2 pr-3 text-right font-mono">
                  {v}
                </td>
              ))}
            </tr>
          ));
        })}
      </tbody>
    </table>
  );
}

export function ResultsView({ summary, days }: { summary: ReturnType<typeof summarize<ResultRow>>; days: number }) {
  const { inPeriod, ranking, medians } = summary;
  const catLabel = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]));

  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-400">Mediana de views por formato</h2>
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {CATEGORIES.map(({ value, label }) => (
            <div key={value} className="min-w-0 glass rounded-[18px] px-3 py-2">
              <dt className="text-xs uppercase tracking-wide text-stone-400">{label}</dt>
              <dd className="font-mono text-lg font-semibold">{fmtNum(medians[value].median)}</dd>
              <dd className="text-xs text-stone-500">
                {medians[value].count} post{medians[value].count === 1 ? "" : "s"}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-400">Ranking por views · {days} dias</h2>
        {ranking.length === 0 ? (
          <Empty>Nenhuma peça com views neste período.</Empty>
        ) : (
          <ol className="divide-y divide-stone-800 glass">
            {ranking.map((r, i) => (
              <li key={r.piece.id} className={`flex items-center gap-3 px-3 py-2.5 ${r.highlight ? "bg-accent-500/10" : ""}`}>
                <span className="w-6 shrink-0 text-right font-mono text-sm text-stone-500">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/pecas/${r.piece.id}`} className="block truncate font-medium">
                    <Codigo c={r.piece.codigo} />
                    {r.piece.title}
                  </Link>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    {r.piece.spaceName && <Badge>{r.piece.spaceName}</Badge>}
                    <Badge tone="sky">{r.category ? catLabel[r.category] : (FORMAT_LABEL[r.piece.format as Format] ?? r.piece.format)}</Badge>
                    {r.highlight && <Badge tone="orange">★ {fmtRatio(r.ratio!)}× a mediana</Badge>}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-sm font-semibold">{fmtNum(r.views)}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-1 text-xs text-stone-500">Views somam Instagram e YouTube. ★ = acima de {HIGHLIGHT_FACTOR}× a mediana do formato (com 2+ posts no formato).</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-400">Por peça</h2>
        {inPeriod.length === 0 && <Empty>Nenhuma peça publicada neste período.</Empty>}
        {inPeriod.length > 0 && <ResultsTable rows={inPeriod} />}
        {inPeriod.map((p) => (
          <article key={p.id} className="glass p-3 lg:hidden">
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              {p.spaceName && <Badge>{p.spaceName}</Badge>}
              <Badge tone="sky">{FORMAT_LABEL[p.format as Format] ?? p.format}</Badge>
              {p.mode === "trial" && <Badge tone="orange">Teste</Badge>}
              {p.when && <span className="text-xs text-stone-400">{dayLabel(p.when, p.tz)}</span>}
            </div>
            <Link href={`/pecas/${p.id}`} className="block break-words font-semibold">
              {p.title}
            </Link>
            {p.metrics.length === 0 && <p className="mt-2 text-sm text-stone-500">Aguardando métricas (48h após publicar).</p>}
            {p.metrics.map((m) => (
              <div key={m.platform} className="mt-3">
                <div className="mb-1 flex items-center justify-between text-xs text-stone-400">
                  <span>{PLATFORM_LABEL[m.platform as Platform] ?? m.platform}</span>
                  {p.urls[m.platform] && (
                    <a href={p.urls[m.platform]} target="_blank" rel="noreferrer" className="text-accent-300 underline underline-offset-2">
                      abrir
                    </a>
                  )}
                </div>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Views", fmtNum(m.views)],
                    ["Alcance", fmtNum(m.reach)],
                    ["Coment.", fmtNum(m.comments)],
                    ["Salvam.", fmtNum(m.saves)],
                    ["Retenção", retention(m.avg_watch_seconds)],
                    ["Curtidas", fmtNum(m.likes)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-stone-800/70 px-1 py-2">
                      <dt className="text-[10px] uppercase tracking-wide text-stone-400">{k}</dt>
                      <dd className="font-mono text-sm font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </article>
        ))}
      </section>
    </div>
  );
}
