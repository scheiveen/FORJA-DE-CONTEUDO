import Link from "next/link";
import { Suspense } from "react";
import { Badge, CardSkeleton, Empty, PageHeader } from "@/components/ui";
import { getSpaces } from "@/lib/data";
import { FORMAT_LABEL, PLATFORM_LABEL } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { dayLabel } from "@/lib/time";
import type { Format, Platform } from "@/lib/zernio";

export default function ResultadosPage() {
  return (
    <main>
      <PageHeader title="Resultados" />
      <Suspense fallback={<CardSkeleton count={1} />}>
        <Resultados />
      </Suspense>
    </main>
  );
}

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "—" : new Intl.NumberFormat("pt-BR").format(n));

async function Resultados() {
  const db = await createClient();
  const [spaces, { data: pieces, error }] = await Promise.all([
    getSpaces(db),
    db
      .from("pieces")
      .select("id, title, space_id, format, mode, published_at, scheduled_at, platform_urls, piece_metrics(*)")
      .or("published_at.not.is.null,stage.eq.Publicado")
      .order("published_at", { ascending: false, nullsFirst: false })
      .limit(100),
  ]);
  if (error) throw new Error(error.message);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));

  return (
    <div className="space-y-3 px-4 py-3">
      <p className="text-sm text-stone-400">Métricas gravadas 48h depois de publicar (cron /api/cron/metricas) ou enviadas pelo Hermes.</p>
      {pieces.length === 0 && <Empty>Nenhuma peça publicada ainda.</Empty>}
      {pieces.map((p) => {
        const s = bySpace.get(p.space_id);
        const when = p.published_at ?? p.scheduled_at;
        const urls = (p.platform_urls ?? {}) as Record<string, string>;
        return (
          <article key={p.id} className="rounded-2xl border border-stone-800 bg-stone-900 p-3">
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              {s && <Badge>{s.name}</Badge>}
              <Badge tone="sky">{FORMAT_LABEL[p.format as Format] ?? p.format}</Badge>
              {p.mode === "trial" && <Badge tone="orange">Teste</Badge>}
              {when && <span className="text-xs text-stone-400">{dayLabel(when, s?.timezone ?? "America/Sao_Paulo")}</span>}
            </div>
            <Link href={`/pecas/${p.id}`} className="block break-words font-semibold">
              {p.title}
            </Link>
            {p.piece_metrics.length === 0 && <p className="mt-2 text-sm text-stone-500">Aguardando métricas (48h após publicar).</p>}
            {p.piece_metrics.map((m) => (
              <div key={m.platform} className="mt-3">
                <div className="mb-1 flex items-center justify-between text-xs text-stone-400">
                  <span>{PLATFORM_LABEL[m.platform as Platform] ?? m.platform}</span>
                  {urls[m.platform] && (
                    <a href={urls[m.platform]} target="_blank" rel="noreferrer" className="text-orange-300 underline underline-offset-2">
                      abrir
                    </a>
                  )}
                </div>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Views", fmt(m.views)],
                    ["Alcance", fmt(m.reach)],
                    ["Coment.", fmt(m.comments)],
                    ["Salvam.", fmt(m.saves)],
                    ["Retenção", m.avg_watch_seconds !== null ? `${String(m.avg_watch_seconds).replace(".", ",")}s` : "—"],
                    ["Curtidas", fmt(m.likes)],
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
        );
      })}
    </div>
  );
}
