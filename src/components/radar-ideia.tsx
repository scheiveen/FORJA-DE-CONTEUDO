"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { descartarIdeia } from "@/app/(app)/actions";
import { Badge, btnGhost, btnPrimary, inputCls } from "./ui";

export type IdeiaRow = {
  id: string;
  titulo: string;
  formato: string;
  origem_url: string | null;
  cena: string;
  falta_definir: string;
  ponto_fraco: string;
  recomendada: boolean;
  status: string;
  motivo_descarte: string | null;
  request_id: string | null;
};

function Campo({ label, v }: { label: string; v: string }) {
  if (!v) return null;
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-400">{label}</p>
      <p className="whitespace-pre-line break-words text-sm text-stone-200">{v}</p>
    </div>
  );
}

export function IdeiaCard({ i }: { i: IdeiaRow }) {
  const [descartando, setDescartando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const descartar = () =>
    start(async () => {
      const r = await descartarIdeia(i.id, motivo);
      setMsg(r.ok ? null : r.message);
      if (r.ok) setDescartando(false);
    });

  return (
    <article className={`flex min-w-0 flex-col gap-3 glass p-4 ${i.recomendada ? "!border-accent-500/60" : ""} ${i.status === "descartada" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        {i.recomendada && <Badge tone="sky">★ Recomendada</Badge>}
        {i.formato && <Badge>{i.formato}</Badge>}
        {i.status === "virou_pedido" && <Badge tone="green">Virou pedido</Badge>}
        {i.status === "descartada" && <Badge tone="red">Descartada</Badge>}
      </div>
      <h3 className="break-words font-semibold">{i.titulo}</h3>
      <Campo label="Cena" v={i.cena} />
      <Campo label="Falta definir" v={i.falta_definir} />
      <Campo label="Ponto fraco" v={i.ponto_fraco} />
      {i.origem_url && (
        <a href={i.origem_url} target="_blank" rel="noopener noreferrer" className="truncate text-sm text-accent-300 underline">
          {i.origem_url}
        </a>
      )}
      {i.status === "descartada" && i.motivo_descarte && <p className="text-sm text-stone-300">Motivo: {i.motivo_descarte}</p>}
      {i.status !== "nova" && (
        <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
          {i.status === "virou_pedido" && i.request_id ? (
            <Link href={`/pedidos/${i.request_id}`} className={btnGhost}>
              Abrir pedido
            </Link>
          ) : (
            <span />
          )}
          <Link href={`/pedidos/novo?ideia=${i.id}`} className={btnPrimary}>
            {i.status === "virou_pedido" ? "Outro pedido" : "Virar pedido"}
          </Link>
        </div>
      )}
      {i.status === "nova" && (
        <div className="mt-auto space-y-2 pt-1">
          {descartando ? (
            <>
              <label htmlFor={`motivo-${i.id}`} className="sr-only">
                Motivo do descarte
              </label>
              <input id={`motivo-${i.id}`} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} autoFocus placeholder="Motivo curto (o Hermes lê)" className={inputCls} />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setDescartando(false)} className={btnGhost}>
                  Voltar
                </button>
                <button type="button" onClick={descartar} disabled={pending || !motivo.trim()} className={btnPrimary}>
                  {pending ? "Salvando…" : "Descartar"}
                </button>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setDescartando(true)} className={btnGhost}>
                Descartar
              </button>
              <Link href={`/pedidos/novo?ideia=${i.id}`} className={btnPrimary}>
                Virar pedido
              </Link>
            </div>
          )}
          {msg && (
            <p role="status" className="text-sm text-red-300">
              {msg}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
