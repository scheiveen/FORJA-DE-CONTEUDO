import Link from "next/link";
import { Suspense } from "react";
import { RequestCard, type RequestRow } from "@/components/request-ui";
import { Empty, ListSkeleton, PageHeader } from "@/components/ui";
import { getSpaces } from "@/lib/data";
import { STATUSES } from "@/lib/requests";
import { createClient } from "@/lib/supabase/server";

export default function PedidosPage() {
  return (
    <main>
      <PageHeader title="Pedidos">
        <Link href="/pedidos/novo" className="flex min-h-11 shrink-0 items-center rounded-lg bg-orange-500 px-3 text-sm font-semibold text-stone-950">
          + Novo pedido
        </Link>
      </PageHeader>
      <Suspense fallback={<ListSkeleton grid />}>
        <Pedidos />
      </Suspense>
    </main>
  );
}

const CLOSED = new Set(["concluido", "cancelado"]);

async function Pedidos() {
  const db = await createClient();
  const [spaces, { data, error }] = await Promise.all([
    getSpaces(db),
    db.from("requests").select("id, titulo, tipo, status, prioridade, horario_desejado, created_at, piece_ids, workspace_id").order("prioridade", { ascending: false }).order("created_at", { ascending: false }).limit(300),
  ]);
  if (error) throw new Error(error.message);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));
  const rows: RequestRow[] = data.map((r) => ({ ...r, spaceName: bySpace.get(r.workspace_id)?.name ?? null, tz: bySpace.get(r.workspace_id)?.timezone ?? "America/Sao_Paulo" }));

  return (
    <div className="space-y-5 px-4 py-3">
      <p className="text-sm text-stone-400">O Hermes pega os pedidos na fila em GET /api/hermes/requests, conversa por aqui e vincula as peças que gerar.</p>
      {rows.length === 0 && <Empty>Nenhum pedido ainda. Use + Novo pedido.</Empty>}
      {STATUSES.map(({ value, label }) => {
        const list = rows.filter((r) => r.status === value);
        if (!list.length) return null;
        const grid = (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((r) => (
              <RequestCard key={r.id} r={r} />
            ))}
          </div>
        );
        const title = (
          <>
            {label} <span className="font-mono text-stone-500">{list.length}</span>
          </>
        );
        return CLOSED.has(value) ? (
          <details key={value}>
            <summary className="mb-2 cursor-pointer text-sm font-semibold uppercase tracking-wide text-stone-400">{title}</summary>
            {grid}
          </details>
        ) : (
          <section key={value}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-400">{title}</h2>
            {grid}
          </section>
        );
      })}
    </div>
  );
}
