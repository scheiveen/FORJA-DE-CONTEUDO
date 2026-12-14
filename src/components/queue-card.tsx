"use client";

import Link from "next/link";
import { NavIcon } from "./bottom-nav";
import { useState, useTransition } from "react";
import { approvePiece, requestAdjustment } from "@/app/(app)/actions";
import type { ResolvedMedia } from "@/lib/media";
import { Badge, btnGhost, btnPrimary, inputCls, Codigo, StageChip } from "./ui";
import { MediaPreview } from "./media-preview";
import { ReviewPanel } from "./review-panel";
import type { ReviewView, VersionInfo, VersionView } from "@/lib/reviews";
import { reviewSeal } from "@/lib/revisor";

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
  adjustmentSource: "erick" | "revisor" | null; // revisor = o Hermes está corrigindo sozinho
  reviewRound: number;
  maxRounds: number;
  scheduled: boolean; // já tem post no Zernio para todas as plataformas
  done: boolean; // etapa Agendado/Publicado
  urgent: string | null; // não aprovada e sai em menos de 2h
  review?: ReviewView | null; // último parecer do revisor
  reviewerOn?: boolean; // undefined = tela não mostra o revisor
  version?: VersionInfo | null; // última versão enviada pelo Hermes
  versions?: VersionView[]; // detalhe: todas, para comparar
};

export function QueueCard({ item, reviewOpen }: { item: QueueItem; reviewOpen?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [note, setNote] = useState("");
  // versão escolhida no seletor (detalhe); a última mostra a peça como está agora
  const versions = item.versions ?? [];
  const [sel, setSel] = useState(versions.length - 1);
  const old = sel >= 0 && sel < versions.length - 1 ? versions[sel] : null;
  const shown = old ? { media: old.media, cover: old.cover, caption: old.caption } : { media: item.media, cover: item.cover, caption: item.caption };
  const correcting = item.adjustmentSource === "revisor";
  const seal = reviewSeal(item.review ?? null, correcting);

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
        {seal && <Badge tone={seal.tone}>Nota {seal.nota}</Badge>}
      </div>
      {seal?.failed && <p className="mb-2 break-words rounded-lg bg-[#F04848]/15 px-3 py-2 text-sm font-semibold text-[#FF8A8A]">Revisor não aprovou: {seal.failed}</p>}

      {versions.length > 1 && (
        <div role="group" aria-label="Versões" className="mb-2 flex flex-wrap items-center gap-1.5">
          {versions.map((v, i) => (
            <button
              key={v.n}
              type="button"
              aria-pressed={i === sel}
              onClick={() => setSel(i)}
              className={`min-h-9 min-w-11 rounded-full border px-3 text-sm font-semibold ${i === sel ? "border-accent-500/60 bg-accent-500/20 text-white" : "border-stone-800 bg-stone-900 text-stone-300"}`}
            >
              v{v.n}
            </button>
          ))}
          {old && <span className="text-xs text-stone-400">versão antiga, só para comparar</span>}
        </div>
      )}

      <MediaPreview key={sel} media={shown.media} cover={shown.cover} ratio={item.format === "carrossel" ? "4/5" : "9/16"} />

      <Link href={`/pecas/${item.id}`} className="mt-3 line-clamp-3 break-words text-base font-semibold leading-snug" title={item.title}>
        <Codigo c={item.codigo} />
        {item.title}
      </Link>
      {item.version && (
        <p className="mt-1 break-words text-xs text-stone-400">
          <span className="font-mono font-semibold text-stone-300">v{item.version.n}</span>
          {item.version.n > 1 && item.version.message ? ` · corrigido: ${item.version.message}` : ""}
        </p>
      )}
      {shown.caption && (
        <details className="mt-1 text-sm text-stone-300" open={!!old}>
          <summary className="cursor-pointer text-stone-400">Legenda{old ? ` (v${old.n})` : ""}</summary>
          <p className="mt-1 whitespace-pre-wrap break-words">{shown.caption}</p>
        </details>
      )}
      {item.adjustmentNote && correcting && (
        <p className="mt-2 rounded-lg bg-accent-500/15 px-3 py-2 text-sm text-[#9DB7FF]">
          Hermes corrigindo (rodada {item.reviewRound} de {item.maxRounds})
        </p>
      )}
      {item.adjustmentNote && !correcting && <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200">Ajuste pedido: {item.adjustmentNote}</p>}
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
