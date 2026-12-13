import { Suspense } from "react";
import { ResultsView, type ResultRow } from "@/components/results-view";
import { ListSkeleton, Chip, PageHeader } from "@/components/ui";
import { getSpaces } from "@/lib/data";
import { parsePeriod, PERIODS, summarize } from "@/lib/resultados";
import { createClient } from "@/lib/supabase/server";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function ResultadosPage({ searchParams }: { searchParams: SP }) {
  return (
    <main>
      <PageHeader title="Resultados" />
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <Resultados searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Resultados({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const days = parsePeriod(sp.dias);
  const espaco = typeof sp.espaco === "string" ? sp.espaco : null;
  const db = await createClient();
  const spaces = await getSpaces(db);
  const selected = spaces.find((s) => s.slug === espaco) ?? null;
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 3600e3).toISOString();

  let q = db
    .from("pieces")
    .select("id, codigo, title, space_id, format, mode, published_at, scheduled_at, platform_urls, piece_metrics(*)")
    .or(`published_at.gte."${since}",and(published_at.is.null,stage.eq.Publicado,scheduled_at.gte."${since}")`)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(500);
  if (selected) q = q.eq("space_id", selected.id);
  const { data: pieces, error } = await q;
  if (error) throw new Error(error.message);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));

  const rows: ResultRow[] = pieces.map((p) => {
    const s = bySpace.get(p.space_id);
    return {
      id: p.id,
      title: p.title,
      codigo: p.codigo,
      format: p.format,
      mode: p.mode,
      when: p.published_at ?? p.scheduled_at,
      spaceName: s?.name ?? null,
      tz: s?.timezone ?? "America/Sao_Paulo",
      urls: (p.platform_urls ?? {}) as Record<string, string>,
      metrics: p.piece_metrics,
    };
  });

  const href = (o: { dias?: number; espaco?: string | null }) => {
    const u = new URLSearchParams();
    const d = o.dias ?? days;
    const e = o.espaco === undefined ? espaco : o.espaco;
    if (d !== 7) u.set("dias", String(d));
    if (e) u.set("espaco", e);
    const s = u.toString();
    return s ? `/resultados?${s}` : "/resultados";
  };

  return (
    <div className="space-y-4 px-4 py-3">
      <div className="snap-row -mx-4 flex gap-2 overflow-x-auto px-4">
        {PERIODS.map((d) => (
          <Chip key={d} href={href({ dias: d })} on={days === d}>
            {d} dias
          </Chip>
        ))}
        <span className="mx-1 w-px shrink-0 bg-stone-800" />
        <Chip href={href({ espaco: null })} on={!selected}>
          Todos
        </Chip>
        {spaces.map((s) => (
          <Chip key={s.id} href={href({ espaco: s.slug })} on={selected?.id === s.id}>
            {s.name}
          </Chip>
        ))}
      </div>
      <p className="text-sm text-stone-400">Métricas gravadas 48h depois de publicar (cron /api/cron/metricas) ou enviadas pelo Hermes.</p>
      <ResultsView summary={summarize(rows, days, now)} days={days} />
    </div>
  );
}
