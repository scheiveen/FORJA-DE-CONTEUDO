import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PieceForm } from "@/components/piece-form";
import { QueueCard } from "@/components/queue-card";
import { PageHeader, PieceSkeleton } from "@/components/ui";
import { getSpaces, toViews } from "@/lib/data";
import { parseMedia } from "@/lib/media";
import { zernioIds } from "@/lib/pieces";
import { toQueueItem } from "@/lib/queue";
import { latestReviews } from "@/lib/reviews";
import { reviewerEnabled } from "@/lib/revisor";
import { createClient } from "@/lib/supabase/server";
import { dayLabel, hourLabel, toLocalNaive } from "@/lib/time";

// Aprovar copia a mídia do Storage para o Zernio (vídeo de até ~60 MB): limite do plano Hobby da Vercel.
export const maxDuration = 60;

export default function PecaPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main>
      <PageHeader title="Peça" />
      <Suspense fallback={<PieceSkeleton />}>
        <Peca params={params} />
      </Suspense>
    </main>
  );
}

const EVENT_LABEL: Record<string, string> = {
  created: "Criada",
  updated: "Editada",
  approved: "Aprovada",
  zernio_scheduled: "Agendada no Zernio",
  zernio_error: "Erro no Zernio",
  zernio_updated: "Atualizada no Zernio",
  zernio_deleted: "Cancelada no Zernio",
  zernio_media: "Mídia enviada ao Zernio",
  adjustment_requested: "Ajuste pedido",
  adjustment_resolved: "Ajuste resolvido",
  published: "Publicada",
  metrics: "Métricas",
};

async function Peca({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const [spaces, { data: piece }, { data: events }] = await Promise.all([
    getSpaces(db),
    db.from("pieces").select("*").eq("id", id).maybeSingle(),
    db.from("piece_events").select("*").eq("piece_id", id).order("created_at", { ascending: false }).limit(100),
  ]);
  if (!piece) notFound();
  const [[view], reviews] = await Promise.all([toViews(db, [piece], spaces), latestReviews(db, [piece.id])]);
  const tz = view.space.timezone;
  const ids = zernioIds(piece.zernio_post_ids);

  return (
    <div className="grid grid-cols-1 gap-6 px-4 py-4 md:grid-cols-2 md:items-start">
      <div className="min-w-0 space-y-2 md:sticky md:top-16">
        <QueueCard item={{ ...toQueueItem(view, new Date()), review: reviews.get(piece.id) ?? null, reviewerOn: reviewerEnabled() }} reviewOpen />

        {Object.keys(ids).length > 0 && (
          <p className="break-all text-xs text-stone-400">
            Zernio:{" "}
            {Object.entries(ids)
              .map(([p, v]) => `${p} ${v}`)
              .join(" · ")}
          </p>
        )}
      </div>

      <div className="min-w-0 space-y-6">
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-400">Editar</h2>
          <PieceForm
            spaces={spaces.map(({ id, name, slug, stages, timezone }) => ({ id, name, slug, stages, timezone }))}
            initial={{
              id: piece.id,
              space_id: piece.space_id,
              title: piece.title,
              format: piece.format,
              platforms: piece.platforms,
              mode: piece.mode,
              scheduled_local: piece.scheduled_at ? toLocalNaive(new Date(piece.scheduled_at), tz).slice(0, 16) : "",
              caption: piece.caption,
              youtube_title: piece.youtube_title ?? "",
              cover_url: piece.cover_url ?? "",
              media: parseMedia(piece.media)
                .map((m) => m.url)
                .join("\n"),
              stage: piece.stage,
              notes: piece.notes ?? "",
            }}
          />
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-400">Histórico</h2>
          <ol className="space-y-2">
            {(events ?? []).map((e) => (
              <li key={e.id} className="rounded-lg border border-stone-800 px-3 py-2 text-sm">
                <div className="flex justify-between gap-2 text-xs text-stone-400">
                  <span>
                    {EVENT_LABEL[e.kind] ?? e.kind} · {e.actor}
                  </span>
                  <span className="shrink-0 font-mono">
                    {dayLabel(e.created_at, tz)} {hourLabel(e.created_at, tz)}
                  </span>
                </div>
                {e.message && <p className="mt-1 whitespace-pre-wrap break-words">{e.message}</p>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
