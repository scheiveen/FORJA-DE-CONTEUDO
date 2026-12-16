"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deletePiece, deleteRequest } from "@/app/(app)/actions";
import type { ApproveResult } from "@/lib/approve";

function Lixeira() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 fill-none stroke-current" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  );
}

type Opcao = { label: string; run: () => Promise<ApproveResult> };

/**
 * Lixeira com confirmação na própria linha. compact: só o ícone (listas e cards); senão botão largo com o aviso.
 * Cada opção é um botão vermelho na confirmação (ex.: "Só o pedido" / "Com as 2 peças").
 */
function Excluir({ nome, titulo, aviso, opcoes, compact, depois }: { nome: string; titulo: string; aviso: string; opcoes: Opcao[]; compact: boolean; depois?: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (o: Opcao) =>
    start(async () => {
      const r = await o.run();
      setMsg(r.ok ? null : r.message);
      if (!r.ok) return;
      setConfirmando(false);
      if (depois) router.push(depois);
    });
  const erro = msg && (
    <p role="status" className={compact ? "absolute right-0 top-full z-20 mt-1 w-[260px] rounded-xl bg-stone-950 px-3 py-2 text-xs text-red-300 shadow-xl" : "text-sm text-red-300"}>
      {msg}
    </p>
  );

  if (compact) {
    return (
      <div className="relative flex h-9 w-9 items-center justify-center">
        {confirmando ? (
          // abre para a esquerda, por cima da lixeira: não estoura a borda do card
          <span className="absolute right-0 top-1/2 z-20 inline-flex -translate-y-1/2 items-center gap-1 rounded-full border border-red-500/40 bg-stone-950 p-1 text-sm shadow-xl">
            {opcoes.map((o) => (
              <button key={o.label} type="button" onClick={() => go(o)} disabled={pending} className="whitespace-nowrap rounded-full bg-red-600 px-3 py-1.5 font-semibold text-white disabled:opacity-60">
                {pending ? "…" : o.label}
              </button>
            ))}
            <button type="button" onClick={() => setConfirmando(false)} className="rounded-full px-3 py-1.5 text-stone-300">
              Não
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmando(true)}
            aria-label={`Excluir ${nome} ${titulo}`}
            title={`Excluir ${nome}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-stone-400 hover:bg-white/10 hover:text-[#FF9A9A]"
          >
            <Lixeira />
          </button>
        )}
        {erro}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {confirmando ? (
        <>
          <p className="text-sm text-stone-300">{aviso}</p>
          <div className={`grid gap-2 ${opcoes.length > 1 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}>
            <button type="button" onClick={() => setConfirmando(false)} className="inline-flex min-h-12 items-center justify-center rounded-full border border-stone-700 px-5 font-semibold text-stone-100 lg:min-h-11">
              Cancelar
            </button>
            {opcoes.map((o) => (
              <button key={o.label} type="button" onClick={() => go(o)} disabled={pending} className="inline-flex min-h-12 items-center justify-center rounded-full bg-red-600 px-5 font-semibold text-white disabled:opacity-60 lg:min-h-11">
                {pending ? "Excluindo…" : o.label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <button type="button" onClick={() => setConfirmando(true)} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-red-500/30 px-5 font-semibold text-[#FF9A9A] hover:bg-red-500/10 lg:min-h-11">
          <Lixeira />
          Excluir {nome}
        </button>
      )}
      {erro}
    </div>
  );
}

const plural = (n: number) => (n === 1 ? "a peça" : `as ${n} peças`);

/** Pedido: com peças vinculadas pergunta se elas vão junto. */
export function ExcluirPedido({ id, titulo, pecas = 0, compact = false }: { id: string; titulo: string; pecas?: number; compact?: boolean }) {
  const opcoes: Opcao[] = pecas
    ? [
        { label: compact ? "Com peças" : `Excluir com ${plural(pecas)}`, run: () => deleteRequest(id, true) },
        { label: compact ? "Só o pedido" : "Só o pedido", run: () => deleteRequest(id, false) },
      ]
    : [{ label: "Excluir", run: () => deleteRequest(id, false) }];
  const aviso = pecas
    ? `Excluir este pedido e a conversa com o Hermes? Ele tem ${pecas} peça${pecas > 1 ? "s" : ""}: escolha se ${pecas > 1 ? "elas saem" : "ela sai"} também (o que estiver agendado é cancelado no Zernio).`
    : "Excluir este pedido e a conversa com o Hermes?";
  return <Excluir nome="pedido" titulo={titulo} aviso={aviso} opcoes={opcoes} compact={compact} depois={compact ? undefined : "/pedidos"} />;
}

/** Peça: agendada e ainda não publicada é cancelada no Zernio antes. */
export function ExcluirPeca({ id, titulo, compact = false, depois }: { id: string; titulo: string; compact?: boolean; depois?: string }) {
  return (
    <Excluir
      nome="peça"
      titulo={titulo}
      aviso="Excluir esta peça? Se estiver agendada, o post é cancelado no Zernio. Se já foi publicada, o post continua na rede; só some da FORJA."
      opcoes={[{ label: "Excluir", run: () => deletePiece(id) }]}
      compact={compact}
      depois={depois}
    />
  );
}
