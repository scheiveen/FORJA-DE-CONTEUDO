import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RequestDetail } from "@/components/request-detail";
import { PageHeader, PieceSkeleton } from "@/components/ui";
import { makeSigner } from "@/lib/data";
import { storagePath } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";

export default function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main>
      <PageHeader title="Pedido" />
      <Suspense fallback={<PieceSkeleton />}>
        <Pedido params={params} />
      </Suspense>
    </main>
  );
}

async function Pedido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const [{ data: r }, { data: messages }] = await Promise.all([
    db.from("requests").select("*, space:spaces(name, timezone)").eq("id", id).maybeSingle(),
    db.from("request_messages").select("*").eq("request_id", id).order("created_at"),
  ]);
  if (!r) notFound();
  const space = r.space as unknown as { name: string; timezone: string } | null;
  const tz = space?.timezone ?? "America/Sao_Paulo";
  const [{ data: pieces }, sign] = await Promise.all([
    r.piece_ids.length ? db.from("pieces").select("id, codigo, title, format, stage").in("id", r.piece_ids) : Promise.resolve({ data: [] as { id: string; codigo: string; title: string; format: string; stage: string }[] }),
    makeSigner(db, r.anexos),
  ]);
  const anexos = await Promise.all(r.anexos.map(async (a) => ({ ref: a, url: await sign(storagePath(a)) })));
  return <RequestDetail r={{ ...r, spaceName: space?.name ?? null }} tz={tz} anexos={anexos} pieces={pieces ?? []} messages={messages ?? []} />;
}
