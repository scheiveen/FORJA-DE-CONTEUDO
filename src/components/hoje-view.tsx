import Link from "next/link";
import { alertHref, TIPO_ALERTA, type AlertRow } from "./alertas";
import {
  AprovadaCard,
  AprovarCard,
  PedidoCard,
  type Aprovada,
} from "./hoje-cards";
import { PlanoCard } from "./plano-card";
import type { QueueItem } from "./queue-card";
import type { Plano } from "@/lib/plano";
import { Badge, Codigo, Empty, SectionTitle } from "./ui";
import { notasCopyExec, PASSOS } from "@/lib/hoje";

export type EmProducao = {
  key: string;
  href: string;
  codigo: string | null;
  titulo: string;
  passo: number;
  msg: { texto: string | null; hora: string } | null;
  notas: string | null;
};
export type RoteiroItem = {
  id: string;
  codigo: string;
  title: string;
  plano: Plano;
};
export type Agendado = {
  id: string;
  codigo: string;
  title: string;
  platforms: string[];
  dia: string;
  hora: string;
};

const h2 =
  "flex items-center gap-2 px-4 pb-3 pt-7 text-xs font-semibold uppercase tracking-[0.06em] text-stone-400";
const grid = "grid grid-cols-1 gap-3 px-4 md:grid-cols-2 lg:gap-4";
const count = "tabular rounded-full bg-white/10 px-2 py-0.5 text-xs text-white";
/** Seção vazia: uma linha, sem caixa. */
const nada = "text-[15px] leading-normal text-stone-300";
const plural = (n: number, um: string, varios: string) =>
  n === 1 ? um : varios;

function Resumo({
  href,
  label,
  n,
  nota,
  tone = "stone",
}: {
  href: string;
  label: string;
  n: number;
  nota: string;
  tone?: "stone" | "warn";
}) {
  return (
    <Link
      href={href}
      className="glass flex min-w-0 flex-col gap-1 !rounded-[20px] p-4"
    >
      <span className="text-[13px] text-stone-400">{label}</span>
      <span className="tabular text-[28px] font-semibold leading-tight">
        {n}
      </span>
      <span
        className={`truncate text-[13px] ${tone === "warn" ? "text-warn" : "text-stone-400"}`}
      >
        {nota}
      </span>
    </Link>
  );
}

/** Tela Hoje: resumo em 4 números e, na ordem do que pede decisão, alertas, roteiros, peças para aprovar, perguntas do Hermes e aprovadas sem horário; depois o que está andando. */
export function HojeView({
  alerts,
  asks,
  items,
  aprovadas,
  emProducao,
  agendados,
  roteiros = [],
  vencidas = 0,
}: {
  roteiros?: RoteiroItem[];
  aprovadas: Aprovada[];
  alerts: AlertRow[];
  asks: { id: string; titulo: string; pergunta: string | null }[];
  items: QueueItem[];
  emProducao: EmProducao[];
  agendados: Agendado[];
  vencidas?: number;
}) {
  const precisa =
    alerts.length +
    asks.length +
    items.length +
    aprovadas.length +
    roteiros.length;
  return (
    <div className="pb-4">
      <div className="grid grid-cols-2 gap-3 px-4 pt-3 lg:grid-cols-4">
        <Resumo
          href="#aprovar"
          label="Para aprovar"
          n={items.length + roteiros.length}
          nota={
            vencidas
              ? `${vencidas} com horário vencido`
              : roteiros.length
                ? `${roteiros.length} ${plural(roteiros.length, "roteiro", "roteiros")}`
                : "nada atrasado"
          }
          tone={vencidas ? "warn" : "stone"}
        />
        <Resumo
          href="#hermes"
          label="Hermes perguntou"
          n={asks.length}
          nota={asks.length ? "esperando sua resposta" : "nenhuma pergunta"}
        />
        <Resumo
          href="#producao"
          label="Em produção"
          n={emProducao.length}
          nota={
            asks.length
              ? `${asks.length} ${plural(asks.length, "pedido parado", "pedidos parados")} em você`
              : "com o Hermes"
          }
        />
        <Resumo
          href="/semana"
          label="Agendado até amanhã"
          n={agendados.length}
          nota="ver semana"
        />
      </div>

      {precisa === 0 && (
        <div className="px-4 pt-6">
          <Empty>Nada esperando você agora.</Empty>
        </div>
      )}

      {alerts.length > 0 && (
        <div className={`${grid} pt-6`}>
          {alerts.map((a) => (
            <article
              key={a.id}
              role="alert"
              className="flex min-w-0 flex-col gap-2 rounded-[22px] border border-[rgba(255,140,140,0.35)] bg-[rgba(190,28,38,0.45)] p-3 text-white"
            >
              <p className="text-sm">
                <strong>{TIPO_ALERTA[a.tipo] ?? a.tipo}:</strong>{" "}
                <span className="break-words text-[#FDE2E2]">{a.mensagem}</span>
              </p>
              <Link
                href={alertHref(a)}
                className="mt-auto flex min-h-12 items-center justify-center rounded-full bg-white text-[15px] font-bold text-[#9F1D24]"
              >
                {a.tipo === "conta_desconectada" ? "Reconectar" : "Ver"}
              </Link>
            </article>
          ))}
        </div>
      )}

      <div id="aprovar" className="scroll-mt-4">
        {roteiros.length > 0 && (
          <>
            <h2 className={h2}>
              Roteiros para aprovar
              <span className={count}>{roteiros.length}</span>
            </h2>
            <div className={grid}>
              {roteiros.map((r) => (
                <PlanoCard
                  key={r.id}
                  pieceId={r.id}
                  plano={r.plano}
                  status="pendente"
                  head={{ codigo: r.codigo, title: r.title }}
                />
              ))}
            </div>
          </>
        )}

        {items.length > 0 && (
          <>
            <h2 className={h2}>
              Para aprovar<span className={count}>{items.length}</span>
            </h2>
            <div className={grid}>
              {items.map((it) => (
                <AprovarCard
                  key={it.id}
                  item={it}
                  notas={notasCopyExec(it.review?.medidas)}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {asks.length > 0 && (
        <section id="hermes" className="scroll-mt-4">
          <div className="flex items-center justify-between pr-4">
            <h2 className={h2}>
              Hermes perguntou<span className={count}>{asks.length}</span>
            </h2>
            <Link
              href="/pedidos"
              className="pt-4 text-sm font-semibold text-accent-300 hover:text-accent-200"
            >
              Ver pedidos
            </Link>
          </div>
          <div className="px-4">
            <div className="glass divide-y divide-white/[0.07] overflow-hidden">
              {asks.map((r) => (
                <PedidoCard
                  key={r.id}
                  id={r.id}
                  titulo={r.titulo}
                  pergunta={r.pergunta}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {aprovadas.length > 0 && (
        <>
          <h2 className={h2}>
            Aprovadas sem horário
            <span className={count}>{aprovadas.length}</span>
          </h2>
          <div className={grid}>
            {aprovadas.map((p) => (
              <AprovadaCard key={p.id} item={p} />
            ))}
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-3 px-4 pt-7 lg:grid-cols-2 lg:gap-4">
        <section
          id="producao"
          className="glass flex min-w-0 scroll-mt-4 flex-col gap-3 p-4 lg:p-5"
        >
          <SectionTitle>Em produção agora</SectionTitle>
          {emProducao.length === 0 ? (
            <>
              <p className={nada}>
                Nada em produção.
                {asks.length
                  ? ` O Hermes está esperando você em ${asks.length} ${plural(asks.length, "pedido", "pedidos")}.`
                  : ""}
              </p>
              <Link
                href="/pedidos"
                className="text-sm font-semibold text-accent-300 hover:text-accent-200"
              >
                Ver pedidos
              </Link>
            </>
          ) : (
            <ul className="divide-y divide-white/[0.07]">
              {emProducao.map((p) => (
                <li key={p.key}>
                  <Link
                    href={p.href}
                    className="block min-w-0 space-y-2.5 py-3 first:pt-0 last:pb-0"
                  >
                    <p className="truncate text-[15px] font-semibold">
                      <Codigo c={p.codigo} />
                      {p.titulo}
                    </p>
                    <Progresso passo={p.passo} />
                    {p.msg?.texto && (
                      <p className="line-clamp-2 break-words text-sm text-stone-300">
                        <span className="tabular text-stone-500">
                          Hermes · {p.msg.hora}
                        </span>{" "}
                        — {p.msg.texto}
                      </p>
                    )}
                    {p.notas && <Badge tone="sky">{p.notas}</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="glass flex min-w-0 flex-col gap-3 p-4 lg:p-5">
          <SectionTitle>Agendado hoje e amanhã</SectionTitle>
          {agendados.length === 0 ? (
            <p className={nada}>Nada agendado para hoje e amanhã.</p>
          ) : (
            <ul className="-mx-1 divide-y divide-white/[0.07]">
              {agendados.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/pecas/${p.id}`}
                    className="flex min-h-11 items-center gap-3 px-1 py-2 text-sm"
                  >
                    <span className="w-[4.5rem] shrink-0 text-xs text-stone-400">
                      {p.dia}
                    </span>
                    <span className="tabular w-11 shrink-0 font-semibold">
                      {p.hora}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      <Codigo c={p.codigo} />
                      {p.title}
                    </span>
                    <span className="shrink-0 text-xs text-stone-400">
                      {p.platforms
                        .map((x) => (x === "instagram" ? "IG" : "YT"))
                        .join(" ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/semana"
            className="mt-auto text-sm font-semibold text-accent-300 hover:text-accent-200"
          >
            Ver semana
          </Link>
        </section>
      </div>
    </div>
  );
}

function Progresso({ passo }: { passo: number }) {
  return (
    <div role="img" aria-label={`Etapa: ${PASSOS[passo]}`}>
      <div className="grid grid-cols-5 gap-1">
        {PASSOS.map((s, i) => (
          <span
            key={s}
            className={`h-1.5 rounded-full ${i <= passo ? "bg-gradient-to-r from-accent-500 to-accent-400" : "bg-white/10"}`}
          />
        ))}
      </div>
      <div className="mt-1 grid grid-cols-5 gap-1 text-[11px]">
        {PASSOS.map((s, i) => (
          <span
            key={s}
            className={`truncate ${i === passo ? "font-semibold text-white" : "text-stone-500"}`}
          >
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}
