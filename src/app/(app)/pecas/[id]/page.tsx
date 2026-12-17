import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExcluirPeca } from "@/components/excluir";
import { PieceForm } from "@/components/piece-form";
import { PlanoCard } from "@/components/plano-card";
import { QueueCard } from "@/components/queue-card";
import { ReviewBody } from "@/components/review-panel";
import { Tabs } from "@/components/tabs";
import { PageHeader, PieceSkeleton } from "@/components/ui";
import { resolvePlanos, toViews } from "@/lib/data";
import { planoStatus, readPlano } from "@/lib/plano";
import { parseMedia } from "@/lib/media";
import { zernioIds } from "@/lib/pieces";
import { toQueueItem } from "@/lib/queue";
import { allReviews, pieceVersions } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";
import { espacos } from "@/lib/espaco-ativo";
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
  reviewed: "Revisada",
  review_requested: "Revisar de novo",
  review_skipped: "Revisão pulada",
  review_exhausted: "Revisor não aprovou",
  published: "Publicada",
  metrics: "Métricas",
  imported: "Importada do Zernio",
  script_approved: "Roteiro aprovado",
  script_change_requested: "Mudança no roteiro",
  script_edited: "Roteiro editado",
  script_skipped: "Roteiro sem aprovação",
};

async function Peca({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const [spaces, { data: piece }, { data: events }] = await Promise.all([
    espacos().then((e) => e.todos),
    db.from("pieces").select("*").eq("id", id).maybeSingle(),
    db.from("piece_events").select("*").eq("piece_id", id).order("created_at", { ascending: false }).limit(100),
  ]);
  if (!piece) notFound();
  const [[view], reviews, versions] = await Promise.all([toViews(db, [piece], spaces), allReviews(db, piece.id), pieceVersions(db, piece.id)]);
  const tz = view.space.timezone;
  const ids = zernioIds(piece.zernio_post_ids);
  const [plano] = await resolvePlanos(db, [readPlano(piece.plano)]);
  const scriptStatus = planoStatus(piece);

  return (
    <div className="grid grid-cols-1 gap-6 px-4 py-4 md:grid-cols-2 md:items-start">
      <div className="min-w-0 space-y-3 md:sticky md:top-16">
        {/* em Roteiro o plano é o que importa: fica acima do card da mídia, com Aprovar roteiro / Mudar */}
        {plano && <PlanoCard pieceId={piece.id} plano={plano} status={scriptStatus} note={scriptStatus === "ajuste" ? piece.adjustment_note : null} open={scriptStatus !== null} />}
        <QueueCard
          item={{ ...toQueueItem(view, new Date()), review: reviews[0] ?? null, reviewerOn: view.space.review_enabled, version: versions.at(-1) ?? null, versions }}
          reviewOpen
        />

        {Object.keys(ids).length > 0 && (
          <p className="break-all text-xs text-stone-400">
            Zernio:{" "}
            {Object.entries(ids)
              .map(([p, v]) => `${p} ${v}`)
              .join(" · ")}
          </p>
        )}
        <ExcluirPeca id={piece.id} titulo={piece.title} depois="/pecas" />
      </div>

      <div className="min-w-0">
        <Tabs
          label="Peça"
          tabs={[
            {
              id: "editar",
              label: "Editar",
              content: (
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
              ),
            },
            {
              id: "revisoes",
              label: `Revisões${reviews.length ? ` (${reviews.length})` : ""}`,
              content: reviews.length ? (
                <ol className="space-y-3">
                  {reviews.map((r, i) => (
                    <li key={r.created_at} className={`rounded-lg border px-3 py-2 text-sm ${r.aprovado ? "border-emerald-500/40" : "border-red-500/40"}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-stone-400">
                        <span>
                          <span className={`text-sm font-semibold ${r.aprovado ? "text-emerald-300" : "text-red-300"}`}>{String(r.nota ?? 0).replace(".", ",")}/10</span>
                          {r.min_score != null && ` · mínimo ${String(r.min_score).replace(".", ",")}`} · {r.aprovado ? "aprovada" : "reprovada"}
                          {i === 0 && " · último"}
                        </span>
                        <span className="font-mono">
                          {dayLabel(r.created_at, tz)} {hourLabel(r.created_at, tz)}
                        </span>
                      </div>
                      <ReviewBody review={r} pieceId={piece.id} />
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-stone-400">Nenhum parecer do revisor ainda.</p>
              ),
            },
            {
              id: "historico",
              label: "Histórico",
              content: (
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
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
