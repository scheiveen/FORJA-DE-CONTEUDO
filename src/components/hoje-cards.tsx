"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { replyRequest } from "@/app/(app)/actions";
import { reviewSeal } from "@/lib/revisor";
import { ExcluirPeca } from "./excluir";
import { MediaPreview } from "./media-preview";
import { appendText, MicButton } from "./mic";
import { ApproveAdjust, CopyCaption } from "./piece-actions";
import type { QueueItem } from "./queue-card";
import { Badge, btnGhost, btnPrimary, Codigo, inputCls } from "./ui";

/** Miniatura: capa, senão a primeira imagem, senão o primeiro quadro do vídeo. Arquivo que não carrega vira "Sem prévia". */
function Thumb({ item }: { item: QueueItem }) {
  const [broken, setBroken] = useState(false);
  const m = item.media[0];
  const src = item.cover ?? (m?.type === "image" ? m.url : null);
  if (!broken && src)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        // a imagem pode falhar antes da hidratação, quando o onError ainda não existe
        ref={(el) => {
          if (el?.complete && el.naturalWidth === 0) setBroken(true);
        }}
        onError={() => setBroken(true)}
        className="h-full w-full object-cover"
      />
    );
  if (!broken && m?.type === "video")
    return (
      <video
        src={`${m.url}#t=0.1`}
        muted
        playsInline
        preload="metadata"
        onError={() => setBroken(true)}
        className="h-full w-full object-cover"
      />
    );
  return (
    <span className="flex h-full items-center justify-center px-1 text-center text-[11px] leading-tight text-stone-500">
      {m || src ? "Sem prévia" : "Sem mídia"}
    </span>
  );
}

/** Peça esperando o Erick: toca na miniatura para ver em tela cheia; Aprovar/Ajustar já no card. */
export function AprovarCard({
  item,
  notas,
}: {
  item: QueueItem;
  notas: string | null;
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const seal = reviewSeal(item.review ?? null, false);
  const ratio = item.format === "carrossel" ? "4/5" : "9/16";
  const meta = [
    item.formatLabel,
    item.mode === "trial" ? "Teste" : null,
    item.media.length > 1 ? `${item.media.length} mídias` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article
      className="glass flex min-w-0 flex-col gap-3 p-3 lg:p-4"
      data-piece={item.id}
    >
      <div className="flex min-w-0 flex-1 gap-3 lg:gap-4">
        <button
          type="button"
          onClick={() => dlg.current?.showModal()}
          aria-label={`Ver ${item.codigo} em tela cheia`}
          className="relative aspect-[9/16] w-[84px] shrink-0 self-start overflow-hidden rounded-[14px] bg-black ring-1 ring-white/10 lg:w-[112px]"
        >
          <Thumb item={item} />
          <span
            aria-hidden
            className="absolute bottom-1.5 left-1.5 flex size-7 items-center justify-center rounded-full bg-black/60 pl-0.5 text-xs text-white backdrop-blur"
          >
            ▶
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`tabular font-semibold ${item.when ? "text-lg" : "text-sm text-stone-400"}`}
            >
              {item.hour}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {item.urgent && (
                <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-[#F04848]/15 px-2.5 text-xs font-bold text-[#FF9A9A]">
                  {item.urgent}
                </span>
              )}
              <span className="-my-2 -mr-1.5">
                <ExcluirPeca id={item.id} titulo={item.title} compact />
              </span>
            </span>
          </div>
          <Link
            href={`/pecas/${item.id}`}
            className="mt-1 line-clamp-2 break-words text-[15px] font-semibold leading-snug lg:text-base"
          >
            {item.title}
          </Link>
          <p className="mt-1 truncate text-xs text-stone-400">
            <span className="font-mono text-stone-300">{item.codigo}</span> ·{" "}
            {meta}
          </p>
          {seal && (
            <p
              className={`mt-2 line-clamp-2 break-words text-xs leading-snug ${seal.failed ? "text-[#FF8A8A]" : "text-stone-300"}`}
            >
              <span
                className={`tabular mr-1.5 inline-flex h-[22px] items-center rounded-full px-2 font-bold ${seal.failed ? "bg-[#F04848]/20" : "bg-[#FFD33F]/15 text-[#FFD33F]"}`}
              >
                Revisor {seal.nota}
              </span>
              {seal.failed ?? notas}
            </p>
          )}
        </div>
      </div>
      <ApproveAdjust
        pieceId={item.id}
        scheduled={item.scheduled}
        approved={item.approved}
        when={item.when}
        semZernio={item.semZernio}
      />

      <dialog
        ref={dlg}
        aria-label={`${item.codigo} · ${item.title}`}
        className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-[#0b0b0c] p-0 text-stone-100 backdrop:bg-black/90"
        onClick={(e) => e.target === dlg.current && dlg.current?.close()}
      >
        <div
          className="mx-auto flex min-h-full max-w-xl flex-col"
          data-piece={item.id}
        >
          <header className="sticky top-0 z-10 flex items-center gap-2 bg-[#0b0b0c]/90 px-3 py-2 backdrop-blur-xl">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              <Codigo c={item.codigo} />
              {item.title}
            </p>
            <button
              type="button"
              onClick={() => dlg.current?.close()}
              aria-label="Fechar"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-xl"
            >
              ×
            </button>
          </header>
          <MediaPreview
            media={item.media}
            cover={item.cover}
            ratio={ratio}
            full
          />
          <section className="flex-1 space-y-2 px-4 py-3">
            {item.caption ? (
              <>
                <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-stone-200">
                  {item.caption}
                </p>
                <CopyCaption text={item.caption} />
              </>
            ) : (
              <p className="text-sm text-stone-500">Sem legenda.</p>
            )}
          </section>
          <div className="sticky bottom-0 bg-[#0b0b0c]/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl">
            <ApproveAdjust
              pieceId={item.id}
              scheduled={item.scheduled}
              approved={item.approved}
              when={item.when}
              semZernio={item.semZernio}
            />
          </div>
        </div>
      </dialog>
    </article>
  );
}

export type Aprovada = {
  id: string;
  codigo: string;
  title: string;
  formatLabel: string;
  hour: string;
  when: string;
  semZernio?: string | null;
};

/** Peça já aprovada, sem post no Zernio: escolher o horário e Agendar (ou Postar agora). */
export function AprovadaCard({ item }: { item: Aprovada }) {
  return (
    <article
      className="glass flex min-w-0 flex-col gap-3 p-3"
      data-piece={item.id}
    >
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          <span className="tabular text-base font-semibold">{item.hour}</span>
          <Badge tone="sky">{item.formatLabel}</Badge>
          <span className="-my-2 ml-auto -mr-1.5">
            <ExcluirPeca id={item.id} titulo={item.title} compact />
          </span>
        </div>
        <Link
          href={`/pecas/${item.id}`}
          className="line-clamp-2 break-words text-[15px] font-semibold leading-snug"
        >
          <Codigo c={item.codigo} />
          {item.title}
        </Link>
      </div>
      <ApproveAdjust
        pieceId={item.id}
        scheduled={false}
        approved
        when={item.when}
        semZernio={item.semZernio}
      />
    </article>
  );
}

/** Pergunta do Hermes num pedido: uma linha da lista, responder ali mesmo (com ditado). */
export function PedidoCard({
  id,
  titulo,
  pergunta,
}: {
  id: string;
  titulo: string;
  pergunta: string | null;
}) {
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
  const qr =
    "inline-flex h-11 items-center rounded-full border border-white/[0.14] bg-white/5 px-3.5 text-[13px] font-medium text-stone-200 lg:h-8 lg:px-3";

  return (
    <article className="flex min-w-0 items-start gap-3.5 px-4 py-4 lg:px-5">
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[rgba(110,149,255,0.5)] bg-accent-500/[0.22] text-[13px] font-bold text-[#C7D6FF]"
      >
        H
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Link
          href={`/pedidos/${id}`}
          className="truncate text-xs text-stone-400 hover:text-stone-200"
        >
          Pedido · {titulo}
        </Link>
        {/* o corte de linhas fica no <p> sem padding: com padding sobra meia linha aparecendo */}
        <p className="line-clamp-4 whitespace-pre-line break-words text-[15px] leading-normal">
          {pergunta ?? "O Hermes está esperando você neste pedido."}
        </p>
        {open ? (
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                placeholder="Responder ao Hermes…"
                aria-label="Responder ao Hermes"
                className={inputCls}
                autoFocus
              />
              <MicButton onText={(t) => setText((v) => appendText(v, t))} />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:max-w-xs">
              <button
                type="button"
                className={btnGhost}
                onClick={() => setOpen(false)}
                disabled={pending}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={btnPrimary}
                onClick={send}
                disabled={pending || !text.trim()}
              >
                {pending ? "Enviando…" : "Enviar"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={qr} onClick={() => setOpen(true)}>
              Responder…
            </button>
            <Link href={`/pedidos/${id}`} className={qr}>
              Abrir pedido
            </Link>
          </div>
        )}
        {msg && (
          <p
            role="status"
            className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}
          >
            {msg.text}
          </p>
        )}
      </div>
    </article>
  );
}
