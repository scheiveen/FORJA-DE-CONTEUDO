"use client";

import Link from "next/link";
import { NavIcon } from "./bottom-nav";
import { useState, useTransition } from "react";
import { approvePiece, requestAdjustment } from "@/app/(app)/actions";
import type { ResolvedMedia } from "@/lib/media";
import { Badge, btnGhost, btnPrimary, inputCls, Codigo, StageChip } from "./ui";
import { MediaPreview } from "./media-preview";
import { ReviewPanel } from "./review-panel";
import type { ReviewView } from "@/lib/reviews";

export type QueueItem = {
  id: string;
  title: string;
  hour: string;
  codigo: string;
  spaceName: string;
  format: string;
  formatLabel: string;
  platforms: string[];
  mode: string;
  stage: string;
  caption: string;
  media: ResolvedMedia[];
  cover: string | null;
  adjustmentNote: string | null;
  scheduled: boolean; // já tem post no Zernio para todas as plataformas
  done: boolean; // etapa Agendado/Publicado
  urgent: string | null; // não aprovada e sai em menos de 2h
  review?: ReviewView | null; // último parecer do revisor
  reviewerOn?: boolean; // undefined = tela não mostra o revisor
};

export function QueueCard({ item, reviewOpen }: { item: QueueItem; reviewOpen?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [note, setNote] = useState("");

  const approve = () =>
    start(async () => {
      const r = await approvePiece(item.id);
      setMsg({ ok: r.ok, text: r.message });
    });

  const ask = () =>
    start(async () => {
      const r = await requestAdjustment(item.id, note);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) {
        setAskOpen(false);
        setNote("");
      }
    });

  return (
    <article className="flex h-full w-full min-w-0 flex-col glass p-3" data-piece={item.id}>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 tabular text-base font-semibold text-stone-100">{item.hour}</span>
        {item.urgent && <span className="inline-flex h-6 items-center gap-1 rounded-full bg-warn px-2.5 text-xs font-bold text-stone-950">⏱ {item.urgent}</span>}
        <Badge>{item.spaceName}</Badge>
        <Badge tone="sky">{item.formatLabel}</Badge>
        {item.platforms.map((p) => (
          <Badge key={p}>{p === "instagram" ? "IG" : "YT"}</Badge>
        ))}
        {item.mode === "trial" && <Badge tone="orange">Teste</Badge>}
        <StageChip stage={item.stage} />
      </div>

      <MediaPreview media={item.media} cover={item.cover} ratio={item.format === "carrossel" ? "4/5" : "9/16"} />

      <Link href={`/pecas/${item.id}`} className="mt-3 line-clamp-3 break-words text-base font-semibold leading-snug" title={item.title}>
        <Codigo c={item.codigo} />
        {item.title}
      </Link>
      {item.caption && (
        <details className="mt-1 text-sm text-stone-300">
          <summary className="cursor-pointer text-stone-400">Legenda</summary>
          <p className="mt-1 whitespace-pre-wrap break-words">{item.caption}</p>
        </details>
      )}
      {item.adjustmentNote && (
        <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {/* o parecer completo já aparece logo abaixo */}
          {item.review && item.adjustmentNote.startsWith("Revisor (") ? "Ajuste pedido pelo revisor (detalhes abaixo)." : `Ajuste pedido: ${item.adjustmentNote}`}
        </p>
      )}
      {item.reviewerOn !== undefined && <ReviewPanel pieceId={item.id} review={item.review ?? null} on={item.reviewerOn} canRun={!item.scheduled && !item.done} open={reviewOpen} />}

      {/* rodapé: no desktop os botões ficam alinhados na base de cards de alturas diferentes */}
      <div className="mt-auto">
        {askOpen && (
          <div className="mt-3 space-y-2">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="O que precisa mudar?" className={inputCls} autoFocus />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={btnGhost} onClick={() => setAskOpen(false)} disabled={pending}>
                Cancelar
              </button>
              <button type="button" className={btnPrimary} onClick={ask} disabled={pending || !note.trim()}>
                {pending ? "Enviando…" : "Enviar ajuste"}
              </button>
            </div>
          </div>
        )}

        {!askOpen && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className={btnGhost} onClick={() => setAskOpen(true)} disabled={pending}>
              Pedir ajuste
            </button>
            <button type="button" className={btnPrimary} onClick={approve} disabled={pending || item.scheduled}>
              {item.scheduled ? "Agendada ✓" : pending ? "Agendando…" : "Aprovar"}
            </button>
          </div>
        )}

        <Link href={`/hermes?peca=${item.id}`} className="mt-1 flex min-h-11 items-center justify-center gap-2 text-sm font-medium text-accent-300">
          <NavIcon name="hermes" size={18} />
          Conversar sobre esta peça
        </Link>

        {msg && (
          <p role="status" className={`mt-2 break-words text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>
            {msg.text}
          </p>
        )}
      </div>
    </article>
  );
}
