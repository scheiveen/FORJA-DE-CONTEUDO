"use client";

import { useState, useTransition } from "react";
import { requestReview } from "@/app/(app)/actions";
import type { ReviewView } from "@/lib/reviews";
import { fmtSec, type Medidas } from "@/lib/revisor";
import { btnGhost } from "./ui";

const fmt = (n: number) => String(n).replace(".", ",");
const MEDIDAS: [keyof Medidas, string, (v: number) => string][] = [
  ["lufs", "LUFS", (v) => fmt(v)],
  ["duracao", "Duração", (v) => `${fmt(v)} s`],
  ["cortes_por_seg", "Cortes/s", (v) => fmt(v)],
  ["quadros_vazios", "Quadros vazios", (v) => fmt(v)],
  ["silencio_max", "Silêncio máx.", (v) => `${fmt(v)} s`],
  ["nota_copy", "Nota Copy", (v) => fmt(v)],
  ["nota_execucao", "Nota Execução", (v) => fmt(v)],
];

/** Pula o player da peça (card da Fila ou do detalhe) para o segundo do problema. */
function seek(pieceId: string, s: number) {
  const video = document.querySelector<HTMLVideoElement>(`[data-piece="${pieceId}"] video`);
  if (!video) return;
  video.currentTime = s;
  video.scrollIntoView({ block: "nearest", behavior: "smooth" });
  void video.play().catch(() => {});
}

/** Parecer do revisor (Hermes) no card: nota, problemas com o segundo, sugestões, medidas e "Revisar de novo". */
export function ReviewPanel({ pieceId, review, on, canRun, open }: { pieceId: string; review: ReviewView | null; on: boolean; canRun: boolean; open?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const run = () =>
    start(async () => {
      setMsg(null);
      setMsg((await requestReview(pieceId)).message);
    });

  if (!on && !review) return <p className="mt-2 text-xs text-stone-500">Revisor desligado neste espaço</p>;
  const pass = review?.aprovado;
  const tone = !review ? "border-stone-800" : pass ? "border-emerald-500/40" : "border-red-500/40";
  return (
    <div className={`mt-2 rounded-lg border ${tone} bg-stone-950/40 px-3 py-2 text-sm`}>
      <details open={open}>
        <summary className="cursor-pointer list-none">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-semibold">Revisor</span>
            {!review && <span className="text-stone-400">sem parecer</span>}
            {review && (
              <span className={pass ? "text-emerald-300" : "text-red-300"}>
                {fmt(review.nota ?? 0)}/10 · {pass ? "aprovada" : `${review.problemas.length} problema${review.problemas.length === 1 ? "" : "s"}`}
              </span>
            )}
          </span>
        </summary>
        {review && <ReviewBody review={review} pieceId={pieceId} />}
        {!on && <p className="mt-2 text-xs text-stone-500">Revisor desligado neste espaço</p>}
        {on && canRun && (
          <button type="button" onClick={run} disabled={pending} className={`${btnGhost} mt-2 w-full`}>
            {pending ? "Devolvendo…" : "Revisar de novo"}
          </button>
        )}
        {msg && <p className="mt-1 text-xs text-stone-300">{msg}</p>}
      </details>
    </div>
  );
}

/** Resumo, problemas (segundo clicável), sugestões e medidas de um parecer. */
export function ReviewBody({ review, pieceId }: { review: ReviewView; pieceId: string }) {
  const med = MEDIDAS.filter(([k]) => typeof review.medidas[k] === "number");
  const words = review.medidas.palavras_proibidas ?? [];
  return (
    <>
        {review.resumo && <p className="mt-1 break-words text-stone-300">{review.resumo}</p>}
        {!!review.problemas.length && (
          <ul className="mt-2 space-y-1">
            {review.problemas.map((p, i) => (
              <li key={i} className="break-words">
                <span className="mr-1 rounded bg-red-500/15 px-1.5 py-0.5 text-xs text-red-200">{p.tipo}</span>
                {p.segundo !== undefined && (
                  <button
                    type="button"
                    onClick={() => seek(pieceId, p.segundo!)}
                    className="mr-1 rounded px-1 font-mono text-xs text-accent-300 underline underline-offset-2"
                    title="Pular o vídeo para este ponto"
                  >
                    {fmtSec(p.segundo)}
                  </button>
                )}
                {p.descricao}
              </li>
            ))}
          </ul>
        )}
        {!!review.sugestoes.length && (
          <>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-stone-400">Sugestões</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-stone-300">
              {review.sugestoes.map((s, i) => (
                <li key={i} className="break-words">
                  {s}
                </li>
              ))}
            </ul>
          </>
        )}
        {(med.length > 0 || words.length > 0) && (
          <>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-stone-400">Medidas</p>
            <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs sm:grid-cols-3">
              {med.map(([k, label, f]) => (
                <div key={k} className="flex min-w-0 justify-between gap-2">
                  <dt className="truncate text-stone-400">{label}</dt>
                  <dd className="font-mono">{f(review.medidas[k] as number)}</dd>
                </div>
              ))}
            </dl>
            {words.length > 0 && <p className="mt-1 break-words text-xs text-red-200">Palavras proibidas: {words.join(", ")}</p>}
          </>
        )}
    </>
  );
}
