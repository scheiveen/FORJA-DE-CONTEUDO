import Link from "next/link";
import { Suspense } from "react";
import { ExcluirPedido } from "@/components/excluir";
import { RequestCard, type RequestRow } from "@/components/request-ui";
import { Badge, Chip, Empty, ListSkeleton, PageHeader, btnHeader, tableCls, tdCls, thCls } from "@/components/ui";
import { TIPO_LABEL, type Tipo } from "@/lib/requests";
import { createClient } from "@/lib/supabase/server";
import { ativoId, spacesAtivos } from "@/lib/espaco-ativo";
import { dayLabel, hourLabel } from "@/lib/time";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function PedidosPage({ searchParams }: { searchParams: SP }) {
  return (
    <main>
      <PageHeader title="Pedidos" subtitle="O que você pediu ao Hermes e em que pé está.">
        <Link href="/pedidos/novo" className={`${btnHeader} lg:hidden`}>
          + Novo pedido
        </Link>
      </PageHeader>
      <Suspense fallback={<ListSkeleton grid />}>
        <Pedidos searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const TABS = [
  { value: "aguardando_erick", label: "Aguardando você", statuses: ["aguardando_erick"] },
  { value: "em_producao", label: "Em produção", statuses: ["em_producao"] },
  { value: "na_fila", label: "Na fila", statuses: ["na_fila"] },
  { value: "concluidos", label: "Concluídos", statuses: ["concluido", "cancelado"] },
];

const PROXIMO: Record<string, string> = {
  aguardando_erick: "Responder ao Hermes",
  em_producao: "Hermes produzindo",
  na_fila: "Na fila do Hermes",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

/** "venceu há 3 dias", "venceu ontem", "vence hoje" ou nada. */
function prazo(iso: string | null, now: Date) {
  if (!iso) return null;
  const d = Math.floor((now.getTime() - new Date(iso).getTime()) / 86400000);
  if (new Date(iso) > now) return null;
  return d <= 0 ? "venceu hoje" : d === 1 ? "venceu ontem" : `venceu há ${d} dias`;
}

async function Pedidos({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const db = await createClient();
  const sid = await ativoId();
  const [spaces, { data, error }] = await Promise.all([
    spacesAtivos(),
    db.from("requests").select("id, titulo, tipo, status, prioridade, horario_desejado, created_at, piece_ids, workspace_id").eq("workspace_id", sid).order("prioridade", { ascending: false }).order("created_at", { ascending: false }).limit(300),
  ]);
  if (error) throw new Error(error.message);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));
  const rows: RequestRow[] = data.map((r) => ({ ...r, spaceName: bySpace.get(r.workspace_id)?.name ?? null, tz: bySpace.get(r.workspace_id)?.timezone ?? "America/Sao_Paulo" }));
  const count = (t: (typeof TABS)[number]) => rows.filter((r) => t.statuses.includes(r.status)).length;
  // sem aba escolhida: a primeira que tem pedido
  const tab = TABS.find((t) => t.value === sp.status) ?? TABS.find((t) => count(t) > 0) ?? TABS[0];
  const list = rows.filter((r) => tab.statuses.includes(r.status));
  const now = new Date();
  const vencidos = tab.value === "aguardando_erick" ? list.filter((r) => prazo(r.horario_desejado, now)).length : 0;

  return (
    <div className="space-y-3 px-4 py-3">
      <nav aria-label="Status" className="snap-row -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        {TABS.map((t) => (
          <Chip key={t.value} href={`/pedidos?status=${t.value}`} on={t.value === tab.value} n={count(t)}>
            {t.label}
          </Chip>
        ))}
      </nav>
      {vencidos > 0 && (
        <p role="note" className="rounded-[18px] border border-warn/25 bg-warn/10 px-4 py-3 text-sm text-stone-200">
          <strong className="text-warn">{vencidos === list.length ? (vencidos === 1 ? "Este está com o prazo vencido." : `Os ${vencidos} estão com o prazo vencido.`) : `${vencidos} com o prazo vencido.`}</strong> Em todos, o próximo passo é uma resposta sua ao Hermes.
        </p>
      )}
      {list.length === 0 && <Empty>{rows.length === 0 ? "Nenhum pedido ainda. Use + Novo pedido." : "Nenhum pedido aqui."}</Empty>}

      {/* celular e tablet: cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
        {list.map((r) => (
          <RequestCard key={r.id} r={r} action={<ExcluirPedido id={r.id} titulo={r.titulo} pecas={r.piece_ids.length} compact />} />
        ))}
      </div>

      {/* desktop: tabela */}
      {list.length > 0 && (
        <div className="glass hidden overflow-hidden lg:block">
          <table className={tableCls}>
            <thead>
              <tr>
                <th scope="col" className={thCls}>
                  Pedido
                </th>
                <th scope="col" className={`${thCls} w-44`}>
                  Prazo
                </th>
                <th scope="col" className={`${thCls} w-56`}>
                  Próximo passo
                </th>
                <th scope="col" className={`${thCls} w-20 text-right`}>
                  Peças
                </th>
                <th scope="col" className={`${thCls} w-14`}>
                  <span className="sr-only">Excluir</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const venceu = prazo(r.horario_desejado, now);
                return (
                  <tr key={r.id} className="hover:bg-white/[0.03]">
                    <th scope="row" className={`${tdCls} font-normal`}>
                      <Link href={`/pedidos/${r.id}`} className="block truncate font-medium text-stone-100 hover:underline">
                        {r.titulo}
                      </Link>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-400">
                        {r.prioridade === "urgente" && <Badge tone="red">Urgente</Badge>}
                        <Badge tone="sky">{TIPO_LABEL[r.tipo as Tipo] ?? r.tipo}</Badge>
                        {spaces.length > 1 && r.spaceName && <Badge>{r.spaceName}</Badge>}
                        <span>
                          pedido {dayLabel(r.created_at, r.tz)} {hourLabel(r.created_at, r.tz)}
                        </span>
                      </span>
                    </th>
                    <td className={`${tdCls} tabular`}>
                      {r.horario_desejado ? (
                        <span className="flex flex-col">
                          <span className="text-stone-200">
                            {dayLabel(r.horario_desejado, r.tz)} {hourLabel(r.horario_desejado, r.tz)}
                          </span>
                          {venceu && tab.value !== "concluidos" && <span className="text-xs text-[#FF9A9A]">{venceu}</span>}
                        </span>
                      ) : (
                        <span className="text-stone-500">sem prazo</span>
                      )}
                    </td>
                    <td className={tdCls}>
                      {r.status === "aguardando_erick" ? (
                        <Link href={`/pedidos/${r.id}`} className="font-semibold text-accent-300 hover:text-accent-200">
                          {PROXIMO[r.status]}
                        </Link>
                      ) : (
                        <span className="text-stone-300">{PROXIMO[r.status] ?? r.status}</span>
                      )}
                    </td>
                    <td className={`${tdCls} tabular text-right text-stone-300`}>{r.piece_ids.length}</td>
                    <td className={`${tdCls} relative px-1 text-right`}>
                      <span className="absolute right-1 top-1/2 -translate-y-1/2">
                        <ExcluirPedido id={r.id} titulo={r.titulo} pecas={r.piece_ids.length} compact />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
