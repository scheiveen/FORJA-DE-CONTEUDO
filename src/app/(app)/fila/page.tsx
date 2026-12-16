import { Suspense } from "react";
import { QueueCard } from "@/components/queue-card";
import { cardGrid, CardSkeleton, Chip, Empty, PageHeader } from "@/components/ui";
import { getSpaces, toViews } from "@/lib/data";
import { toQueueItem } from "@/lib/queue";
import { latestReviews, latestVersions } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";
import { DAY_FILTERS, dayLabel, dayRange, parseDayFilter } from "@/lib/time";

// Aprovar copia a mídia do Storage para o Zernio (vídeo de até ~60 MB): limite do plano Hobby da Vercel.
export const maxDuration = 60;

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function FilaPage({ searchParams }: { searchParams: SP }) {
  return (
    <main>
      <PageHeader title="Fila" subtitle="Tudo que tem horário, na ordem em que vai ao ar." />
      <Suspense fallback={<CardSkeleton />}>
        <Fila searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Fila({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const dia = parseDayFilter(sp.dia);
  const espaco = typeof sp.espaco === "string" ? sp.espaco : null;

  const db = await createClient();
  const spaces = await getSpaces(db);
  const selected = spaces.find((s) => s.slug === espaco) ?? null;
  const tz = selected?.timezone ?? spaces[0]?.timezone ?? "America/Sao_Paulo";
  const { from, to } = dayRange(dia, tz);

  let q = db.from("pieces").select("*").gte("scheduled_at", from.toISOString()).lt("scheduled_at", to.toISOString()).order("scheduled_at");
  if (selected) q = q.eq("space_id", selected.id);
  const { data: pieces, error } = await q;
  if (error) throw new Error(error.message);

  const ids = (pieces ?? []).map((p) => p.id);
  const [views, reviews, versions] = await Promise.all([toViews(db, pieces, spaces), latestReviews(db, ids), latestVersions(db, ids)]);
  const now = new Date();
  const href = (o: { dia?: string; espaco?: string | null }) => {
    const p = new URLSearchParams();
    const d = o.dia ?? dia;
    const e = o.espaco === undefined ? espaco : o.espaco;
    if (d !== "hoje") p.set("dia", d);
    if (e) p.set("espaco", e);
    const s = p.toString();
    return s ? `/fila?${s}` : "/fila";
  };

  // agrupa por dia (na semana) e mantém a ordem por hora
  const groups = new Map<string, typeof views>();
  for (const v of views) {
    const key = dia === "semana" && v.scheduled_at ? dayLabel(v.scheduled_at, v.space.timezone) : "";
    groups.set(key, [...(groups.get(key) ?? []), v]);
  }

  return (
    <div className="space-y-3 px-4 py-3">
      <div className="snap-row -mx-4 flex gap-2 overflow-x-auto px-4">
        {DAY_FILTERS.map((d) => (
          <Chip key={d.value} href={href({ dia: d.value })} on={dia === d.value}>
            {d.label}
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

      <p className="text-sm text-stone-400">
        {views.length === 0 ? "Nada previsto." : `${views.length} peça${views.length > 1 ? "s" : ""}`} · {views.filter((v) => toQueueItem(v, now).scheduled).length} agendada(s)
      </p>

      {views.length === 0 && <Empty>Nenhuma peça com data neste período. O Hermes envia pela API ou você cria em Peças.</Empty>}

      {[...groups.entries()].map(([day, list]) => (
        <section key={day || "dia"} className={cardGrid}>
          {day && <h2 className="col-span-full pt-2 text-sm font-semibold uppercase tracking-wide text-stone-400">{day}</h2>}
          {list.map((v) => (
            <QueueCard key={v.id} item={{ ...toQueueItem(v, now), review: reviews.get(v.id) ?? null, reviewerOn: v.space.review_enabled, version: versions.get(v.id) ?? null }} />
          ))}
        </section>
      ))}
    </div>
  );
}
