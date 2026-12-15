"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { replyRequest } from "@/app/(app)/actions";
import { reviewSeal } from "@/lib/revisor";
import { MediaPreview } from "./media-preview";
import { appendText, MicButton } from "./mic";
import { ApproveAdjust, CopyCaption } from "./piece-actions";
import type { QueueItem } from "./queue-card";
import { Badge, btnGhost, btnPrimary, Codigo, inputCls } from "./ui";

/** Miniatura: capa, senão a primeira imagem, senão o primeiro quadro do vídeo. */
function Thumb({ item }: { item: QueueItem }) {
  const m = item.media[0];
  const src = item.cover ?? (m?.type === "image" ? m.url : null);
  if (src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className="h-full w-full object-cover" />;
  if (m?.type === "video") return <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />;
  return <span className="flex h-full items-center justify-center text-xs text-stone-500">Sem mídia</span>;
}

/** Peça esperando o Erick: toca na miniatura para ver em tela cheia; Aprovar/Ajustar já no card. */
export function AprovarCard({ item, notas }: { item: QueueItem; notas: string | null }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const seal = reviewSeal(item.review ?? null, false);
  const ratio = item.format === "carrossel" ? "4/5" : "9/16";

  return (
    <article className="glass flex min-w-0 flex-col gap-3 p-3" data-piece={item.id}>
      <div className="flex min-w-0 gap-3">
        <button
          type="button"
          onClick={() => dlg.current?.showModal()}
          aria-label={`Ver ${item.codigo} em tela cheia`}
          className="relative h-32 w-[72px] shrink-0 overflow-hidden rounded-xl bg-black"
        >
          <Thumb item={item} />
          <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-black/25 text-2xl text-white">
            ▶
          </span>
          {item.media.length > 1 && <span className="absolute right-1 top-1 rounded-full bg-black/70 px-1.5 text-[10px] font-bold text-white">{item.media.length}</span>}
        </button>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <span className="tabular text-base font-semibold">{item.hour}</span>
            {item.urgent && <span className="inline-flex h-6 items-center rounded-full bg-warn px-2.5 text-xs font-bold text-stone-950">⏱ {item.urgent}</span>}
            <Badge tone="sky">{item.formatLabel}</Badge>
            {item.mode === "trial" && <Badge tone="orange">Teste</Badge>}
            {seal && <Badge tone={seal.tone}>Nota {seal.nota}</Badge>}
          </div>
          <Link href={`/pecas/${item.id}`} className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">
            <Codigo c={item.codigo} />
            {item.title}
          </Link>
          {notas && <p className="mt-1 text-xs font-semibold text-stone-300">{notas}</p>}
          {seal?.failed && <p className="mt-1 line-clamp-2 text-xs font-semibold text-[#FF8A8A]">Revisor não aprovou: {seal.failed}</p>}
        </div>
      </div>
      <ApproveAdjust pieceId={item.id} scheduled={item.scheduled} approved={item.approved} when={item.when} />

      <dialog
        ref={dlg}
        aria-label={`${item.codigo} · ${item.title}`}
        className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-[#0b0b0c] p-0 text-stone-100 backdrop:bg-black/90"
        onClick={(e) => e.target === dlg.current && dlg.current?.close()}
      >
        <div className="mx-auto flex min-h-full max-w-xl flex-col" data-piece={item.id}>
          <header className="sticky top-0 z-10 flex items-center gap-2 bg-[#0b0b0c]/90 px-3 py-2 backdrop-blur-xl">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              <Codigo c={item.codigo} />
              {item.title}
            </p>
            <button type="button" onClick={() => dlg.current?.close()} aria-label="Fechar" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-xl">
              ×
            </button>
          </header>
          <MediaPreview media={item.media} cover={item.cover} ratio={ratio} full />
          <section className="flex-1 space-y-2 px-4 py-3">
            {item.caption ? (
              <>
                <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-stone-200">{item.caption}</p>
                <CopyCaption text={item.caption} />
              </>
            ) : (
              <p className="text-sm text-stone-500">Sem legenda.</p>
            )}
          </section>
          <div className="sticky bottom-0 bg-[#0b0b0c]/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl">
            <ApproveAdjust pieceId={item.id} scheduled={item.scheduled} approved={item.approved} when={item.when} />
          </div>
        </div>
      </dialog>
    </article>
  );
}

export type Aprovada = { id: string; codigo: string; title: string; formatLabel: string; hour: string; when: string };

/** Peça já aprovada, sem post no Zernio: escolher o horário e Agendar (ou Postar agora). */
export function AprovadaCard({ item }: { item: Aprovada }) {
  return (
    <article className="glass flex min-w-0 flex-col gap-3 p-3" data-piece={item.id}>
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          <span className="tabular text-base font-semibold">{item.hour}</span>
          <Badge tone="sky">{item.formatLabel}</Badge>
        </div>
        <Link href={`/pecas/${item.id}`} className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">
          <Codigo c={item.codigo} />
          {item.title}
        </Link>
      </div>
      <ApproveAdjust pieceId={item.id} scheduled={false} approved when={item.when} />
    </article>
  );
}

/** Pedido em que o Hermes perguntou algo: responder ali mesmo (com ditado). */
export function PedidoCard({ id, titulo, pergunta }: { id: string; titulo: string; pergunta: string | null }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      const r = await replyRequest(id, text);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) {
        setText("");
        setOpen(false);
      }
    });

  return (
    <article className="glass flex min-w-0 flex-col gap-2 p-3">
      <div className="flex items-center gap-2">
        <Badge tone="orange">Pedido</Badge>
        <Link href={`/pedidos/${id}`} className="min-w-0 flex-1 truncate text-[15px] font-semibold">
          {titulo}
        </Link>
      </div>
      {pergunta && <p className="line-clamp-4 whitespace-pre-wrap break-words rounded-xl bg-white/5 px-3 py-2 text-sm text-stone-200">Hermes: {pergunta}</p>}
      {open ? (
        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Responder ao Hermes…" aria-label="Responder ao Hermes" className={inputCls} autoFocus />
            <MicButton onText={(t) => setText((v) => appendText(v, t))} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={btnGhost} onClick={() => setOpen(false)} disabled={pending}>
              Cancelar
            </button>
            <button type="button" className={btnPrimary} onClick={send} disabled={pending || !text.trim()}>
              {pending ? "Enviando…" : "Enviar"}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={`${btnPrimary} min-h-14 text-base lg:min-h-12`} onClick={() => setOpen(true)}>
          Responder
        </button>
      )}
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>
          {msg.text}
        </p>
      )}
    </article>
  );
}
