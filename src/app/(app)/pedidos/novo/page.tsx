import { Suspense } from "react";
import { RequestForm, type RequestInitial } from "@/components/request-form";
import { Empty, ListSkeleton, PageHeader } from "@/components/ui";
import { briefingFromIdeia, pedidoFromDestaque, pedidoFromRelatorio, tipoFromFormato, type Destaque } from "@/lib/radar";
import { createClient } from "@/lib/supabase/server";
import { spacesAtivos } from "@/lib/espaco-ativo";

export default function NovoPedidoPage({ searchParams }: { searchParams: Promise<{ ideia?: string; radar?: string; destaque?: string }> }) {
  return (
    <main>
      <PageHeader title="Novo pedido" subtitle="O Hermes lê o pedido, responde por aqui se tiver dúvida e só então produz." />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Novo searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Novo({ searchParams }: { searchParams: Promise<{ ideia?: string; radar?: string; destaque?: string }> }) {
  const { ideia, radar, destaque } = await searchParams;
  const uuid = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v);
  const db = await createClient();
  const [spaces, { data: i }, { data: r }] = await Promise.all([
    spacesAtivos(),
    // ?ideia=<id>: pedido a partir de qualquer ideia do Radar (nova, descartada ou que já virou pedido)
    uuid(ideia) ? db.from("radar_ideas").select("*").eq("id", ideia!).maybeSingle() : Promise.resolve({ data: null }),
    // ?radar=<relatório>[&destaque=<n>]: o relatório inteiro ou um destaque dele
    uuid(radar) ? db.from("radar_reports").select("id, titulo, resumo_md, destaques, workspace_id").eq("id", radar!).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!spaces.length) return <Empty>Crie um espaço primeiro.</Empty>;
  const destaques = (Array.isArray(r?.destaques) ? r.destaques : []) as Destaque[];
  const d = r && destaque !== undefined && /^\d+$/.test(destaque) ? (destaques[Number(destaque)] ?? null) : null;
  let initial: RequestInitial | undefined;
  let nota: string | null = null;
  if (i) {
    initial = { ideia_id: i.id, space_id: i.workspace_id, tipo: tipoFromFormato(i.formato), titulo: i.titulo.slice(0, 120), briefing: briefingFromIdeia(i), links: i.origem_url ?? "" };
    nota =
      i.status === "virou_pedido"
        ? "Ideia do Radar que já virou pedido. Este será mais um pedido a partir dela."
        : i.status === "descartada"
          ? "Ideia do Radar que tinha sido descartada. Ao criar, ela volta e fica marcada como “virou pedido”."
          : "Ideia do Radar. Ao criar, ela fica marcada como “virou pedido”.";
  } else if (r && d) {
    initial = { ideia_id: "", space_id: r.workspace_id, ...pedidoFromDestaque(d, r.titulo) };
    nota = `Destaque do Radar “${r.titulo}”.`;
  } else if (r) {
    initial = { ideia_id: "", space_id: r.workspace_id, ...pedidoFromRelatorio({ titulo: r.titulo, resumo_md: r.resumo_md, destaques }) };
    nota = `Relatório do Radar “${r.titulo}” inteiro. Ajuste o briefing para o que você quer produzir.`;
  }
  return (
    <div className="max-w-3xl px-4 py-4">
      {nota && <p className="mb-3 text-sm text-stone-400">{nota}</p>}
      <RequestForm spaces={spaces.map(({ id, name, slug, timezone }) => ({ id, name, slug, timezone }))} initial={initial} />
    </div>
  );
}
