import Link from "next/link";
import { alertHref, TIPO_ALERTA, type AlertRow } from "./alertas";
import { AprovadaCard, AprovarCard, PedidoCard, type Aprovada } from "./hoje-cards";
import { PlanoCard } from "./plano-card";
import type { QueueItem } from "./queue-card";
import type { Plano } from "@/lib/plano";
import { Badge, Codigo, Empty } from "./ui";
import { notasCopyExec, PASSOS } from "@/lib/hoje";

export type EmProducao = { key: string; href: string; codigo: string | null; titulo: string; passo: number; msg: { texto: string | null; hora: string } | null; notas: string | null };
export type RoteiroItem = { id: string; codigo: string; title: string; plano: Plano };
export type Agendado = { id: string; codigo: string; title: string; platforms: string[]; dia: string; hora: string };

const h2 = "flex items-center gap-2 px-4 pb-2.5 pt-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-stone-400";
const grid = "grid grid-cols-1 gap-3 px-4 md:grid-cols-2 xl:grid-cols-3";
const count = "rounded-full bg-white/10 px-2 py-0.5 text-xs text-white";
/** Seção vazia: uma linha, sem caixa. */
const nada = "px-4 text-sm text-stone-500";

/** Tela Hoje, na ordem do que pede decisão: alertas, roteiros para aprovar (antes do render), peças para aprovar, perguntas do Hermes, aprovadas sem horário; depois o que está andando. */
export function HojeView({ alerts, asks, items, aprovadas, emProducao, agendados, roteiros = [] }: { roteiros?: RoteiroItem[]; aprovadas: Aprovada[]; alerts: AlertRow[]; asks: { id: string; titulo: string; pergunta: string | null }[]; items: QueueItem[]; emProducao: EmProducao[]; agendados: Agendado[] }) {
  const precisa = alerts.length + asks.length + items.length + aprovadas.length + roteiros.length;
  return (
    <div className="pb-4">
      {precisa === 0 && (
        <div className="px-4 pt-2">
          <Empty>Nada esperando você agora.</Empty>
        </div>
      )}

      {alerts.length > 0 && (
        <div className={`${grid} pt-2`}>
          {alerts.map((a) => (
            <article key={a.id} role="alert" className="flex min-w-0 flex-col gap-2 rounded-[22px] border border-[rgba(255,140,140,0.35)] bg-[rgba(190,28,38,0.45)] p-3 text-white">
              <p className="text-sm">
                <strong>{TIPO_ALERTA[a.tipo] ?? a.tipo}:</strong> <span className="break-words text-[#FDE2E2]">{a.mensagem}</span>
              </p>
              <Link href={alertHref(a)} className="mt-auto flex min-h-12 items-center justify-center rounded-full bg-white text-[15px] font-bold text-[#9F1D24]">
                {a.tipo === "conta_desconectada" ? "Reconectar" : "Ver"}
              </Link>
            </article>
          ))}
        </div>
      )}

      {roteiros.length > 0 && (
        <>
          <h2 className={h2}>
            Roteiros para aprovar<span className="rounded-full bg-accent-500/25 px-2 py-0.5 text-xs text-white">{roteiros.length}</span>
          </h2>
          <div className={grid}>
            {roteiros.map((r) => (
              <PlanoCard key={r.id} pieceId={r.id} plano={r.plano} status="pendente" head={{ codigo: r.codigo, title: r.title }} />
            ))}
          </div>
        </>
      )}

      {items.length > 0 && (
        <>
          <h2 className={h2}>
            Para aprovar<span className="rounded-full bg-accent-500/25 px-2 py-0.5 text-xs text-white">{items.length}</span>
          </h2>
          <div className={grid}>
            {items.map((it) => (
              <AprovarCard key={it.id} item={it} notas={notasCopyExec(it.review?.medidas)} />
            ))}
          </div>
        </>
      )}

      {asks.length > 0 && (
        <>
          <h2 className={h2}>
            Hermes perguntou<span className={count}>{asks.length}</span>
          </h2>
          <div className={grid}>
            {asks.map((r) => (
              <PedidoCard key={r.id} id={r.id} titulo={r.titulo} pergunta={r.pergunta} />
            ))}
          </div>
        </>
      )}

      {aprovadas.length > 0 && (
        <>
          <h2 className={h2}>
            Aprovadas sem horário<span className={count}>{aprovadas.length}</span>
          </h2>
          <div className={grid}>
            {aprovadas.map((p) => (
              <AprovadaCard key={p.id} item={p} />
            ))}
          </div>
        </>
      )}

      <h2 className={h2}>Em produção agora</h2>
      {emProducao.length === 0 && <p className={nada}>O Hermes não está produzindo nada agora.</p>}
      <div className={grid}>
        {emProducao.map((p) => (
          <Link key={p.key} href={p.href} className="glass block min-w-0 space-y-2.5 p-3">
            <p className="truncate text-[15px] font-semibold">
              <Codigo c={p.codigo} />
              {p.titulo}
            </p>
            <Progresso passo={p.passo} />
            {p.msg?.texto && (
              <p className="line-clamp-2 break-words text-sm text-stone-300">
                <span className="tabular text-stone-500">Hermes · {p.msg.hora}</span> — {p.msg.texto}
              </p>
            )}
            {p.notas && <Badge tone="sky">{p.notas}</Badge>}
          </Link>
        ))}
      </div>

      <h2 className={h2}>Agendado hoje e amanhã</h2>
      <div className="px-4">
        {agendados.length === 0 ? (
          <p className="text-sm text-stone-500">Nada agendado para hoje e amanhã.</p>
        ) : (
          <ul className="glass divide-y divide-white/5">
            {agendados.map((p) => (
              <li key={p.id}>
                <Link href={`/pecas/${p.id}`} className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm">
                  <span className="w-[4.5rem] shrink-0 text-xs text-stone-400">{p.dia}</span>
                  <span className="tabular w-11 shrink-0 font-semibold">{p.hora}</span>
                  <span className="min-w-0 flex-1 truncate">
                    <Codigo c={p.codigo} />
                    {p.title}
                  </span>
                  <span className="shrink-0 text-xs text-stone-400">{p.platforms.map((x) => (x === "instagram" ? "IG" : "YT")).join(" ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Progresso({ passo }: { passo: number }) {
  return (
    <div role="img" aria-label={`Etapa: ${PASSOS[passo]}`}>
      <div className="grid grid-cols-5 gap-1">
        {PASSOS.map((s, i) => (
          <span key={s} className={`h-1.5 rounded-full ${i <= passo ? "bg-gradient-to-r from-accent-500 to-accent-400" : "bg-white/10"}`} />
        ))}
      </div>
      <div className="mt-1 grid grid-cols-5 gap-1 text-[11px]">
        {PASSOS.map((s, i) => (
          <span key={s} className={`truncate ${i === passo ? "font-semibold text-white" : "text-stone-500"}`}>
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}
