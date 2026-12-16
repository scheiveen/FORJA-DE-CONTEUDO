import { Suspense } from "react";
import { RequestForm, type RequestInitial } from "@/components/request-form";
import { Empty, ListSkeleton, PageHeader } from "@/components/ui";
import { getSpaces } from "@/lib/data";
import { briefingFromIdeia, tipoFromFormato } from "@/lib/radar";
import { createClient } from "@/lib/supabase/server";

export default function NovoPedidoPage({ searchParams }: { searchParams: Promise<{ ideia?: string }> }) {
  return (
    <main>
      <PageHeader title="Novo pedido" subtitle="O Hermes lê o pedido, responde por aqui se tiver dúvida e só então produz." />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Novo searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Novo({ searchParams }: { searchParams: Promise<{ ideia?: string }> }) {
  const { ideia } = await searchParams;
  const db = await createClient();
  const [spaces, { data: i }] = await Promise.all([
    getSpaces(db),
    // ?ideia=<id>: pedido a partir de uma ideia do Radar ainda nova
    ideia && /^[0-9a-f-]{36}$/i.test(ideia) ? db.from("radar_ideas").select("*").eq("id", ideia).eq("status", "nova").maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!spaces.length) return <Empty>Crie um espaço primeiro.</Empty>;
  const initial: RequestInitial | undefined = i
    ? { ideia_id: i.id, space_id: i.workspace_id, tipo: tipoFromFormato(i.formato), titulo: i.titulo.slice(0, 120), briefing: briefingFromIdeia(i), links: i.origem_url ?? "" }
    : undefined;
  return (
    <div className="max-w-3xl px-4 py-4">
      {i && <p className="mb-3 text-sm text-stone-400">Ideia do Radar. Ao criar, ela fica marcada como “virou pedido”.</p>}
      <RequestForm spaces={spaces.map(({ id, name, slug, timezone }) => ({ id, name, slug, timezone }))} initial={initial} />
    </div>
  );
}
