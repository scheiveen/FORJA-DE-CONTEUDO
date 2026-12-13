"use client";

import { useState, useTransition } from "react";
import { rerunReview } from "@/app/(app)/actions";
import type { ReviewView } from "@/lib/reviews";
import { btnGhost } from "./ui";

const fmt = (n: number) => String(n).replace(".", ",");

/** Parecer do revisor no card: nota, problemas, sugestões e "Revisar de novo". */
export function ReviewPanel({ pieceId, review, on, canRun, open }: { pieceId: string; review: ReviewView | null; on: boolean; canRun: boolean; open?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const run = () =>
    start(async () => {
      setMsg(null);
      setMsg((await rerunReview(pieceId)).message);
    });

  if (!on && !review) return <p className="mt-2 text-xs text-stone-500">Revisor desligado</p>;
  const ok = review?.status === "ok";
  const tone = !review ? "border-stone-800" : !ok ? "border-amber-500/40" : review.aprovado ? "border-emerald-500/40" : "border-red-500/40";
  return (
    <div className={`mt-2 rounded-lg border ${tone} bg-stone-950/40 px-3 py-2 text-sm`}>
      <details open={open}>
        <summary className="cursor-pointer list-none">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-semibold">Revisor</span>
            {!review && <span className="text-stone-400">sem parecer</span>}
            {review && !ok && <span className="text-amber-300">falhou</span>}
            {review && ok && (
              <span className={review.aprovado ? "text-emerald-300" : "text-red-300"}>
                {fmt(review.nota ?? 0)}/10 · {review.aprovado ? "aprovada" : `${review.problemas.length} problema${review.problemas.length === 1 ? "" : "s"}`}
              </span>
            )}
          </span>
        </summary>
        {review && !ok && <p className="mt-1 break-words text-amber-200">{review.erro}</p>}
        {review?.resumo && <p className="mt-1 break-words text-stone-300">{review.resumo}</p>}
        {!!review?.problemas.length && (
          <ul className="mt-2 space-y-1">
            {review.problemas.map((p, i) => (
              <li key={i} className="break-words">
                <span className="mr-1 rounded bg-red-500/15 px-1.5 py-0.5 text-xs text-red-200">{p.tipo}</span>
                {p.descricao}
              </li>
            ))}
          </ul>
        )}
        {!!review?.sugestoes.length && (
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
        {!on && <p className="mt-2 text-xs text-stone-500">Revisor desligado</p>}
        {on && canRun && (
          <button type="button" onClick={run} disabled={pending} className={`${btnGhost} mt-2 w-full`}>
            {pending ? "Revisando… (até 1 min)" : review ? "Revisar de novo" : "Revisar"}
          </button>
        )}
        {msg && <p className="mt-1 text-xs text-stone-300">{msg}</p>}
      </details>
    </div>
  );
}
