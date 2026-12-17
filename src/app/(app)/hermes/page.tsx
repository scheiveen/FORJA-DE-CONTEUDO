import { Suspense } from "react";
import { ChatComposer, ChatThread, type ChatMsg } from "@/components/chat";
import { PageHeader } from "@/components/ui";
import { esperandoHermes } from "@/lib/chat";
import { makeSigner } from "@/lib/data";
import { storagePath } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { ativoId, spacesAtivos } from "@/lib/espaco-ativo";

type SP = Promise<{ peca?: string; pedido?: string }>;
const isId = (v: string | undefined): v is string => !!v && /^[0-9a-f-]{36}$/i.test(v);

export default function HermesPage({ searchParams }: { searchParams: SP }) {
  return (
    <main className="flex min-h-[calc(100dvh-7rem)] flex-col lg:min-h-dvh">
      <PageHeader title="Hermes" subtitle="Conversa com o Hermes sobre peças e pedidos." />
      <Suspense fallback={<p className="px-4 py-6 text-sm text-stone-500">Carregando conversa…</p>}>
        <Chat searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Chat({ searchParams }: { searchParams: SP }) {
  const { peca, pedido } = await searchParams;
  const db = await createClient();
  const sid = await ativoId();
  const [{ data: rows }, spaces] = await Promise.all([db.from("chat_messages").select("*").eq("workspace_id", sid).order("created_at", { ascending: false }).limit(200), spacesAtivos()]);
  const msgs = (rows ?? []).reverse();

  // títulos dos chips: os das mensagens e o do contexto aberto (?peca= / ?pedido=)
  const pieceIds = [...new Set([...msgs.map((m) => m.piece_id), isId(peca) ? peca : null].filter((v): v is string => !!v))];
  const requestIds = [...new Set([...msgs.map((m) => m.request_id), isId(pedido) ? pedido : null].filter((v): v is string => !!v))];
  const [{ data: pieces }, { data: requests }, sign] = await Promise.all([
    pieceIds.length ? db.from("pieces").select("id, codigo, title, space_id").eq("space_id", sid).in("id", pieceIds) : Promise.resolve({ data: [] }),
    requestIds.length ? db.from("requests").select("id, titulo, workspace_id").eq("workspace_id", sid).in("id", requestIds) : Promise.resolve({ data: [] }),
    makeSigner(
      db,
      msgs.flatMap((m) => m.anexos),
    ),
  ]);
  const pieceTitle = new Map((pieces ?? []).map((p) => [p.id, `${p.codigo} · ${p.title}`]));
  const requestTitle = new Map((requests ?? []).map((r) => [r.id, r.titulo]));

  const messages: ChatMsg[] = await Promise.all(
    msgs.map(async (m) => ({
      id: m.id,
      autor: m.autor,
      texto: m.texto,
      created_at: m.created_at,
      contexto: m.piece_id
        ? { tipo: "peca" as const, id: m.piece_id, titulo: pieceTitle.get(m.piece_id) ?? "Peça" }
        : m.request_id
          ? { tipo: "pedido" as const, id: m.request_id, titulo: requestTitle.get(m.request_id) ?? "Pedido" }
          : null,
      anexos: await Promise.all(m.anexos.map(async (a) => ({ nome: a.split("/").pop() ?? a, url: await sign(storagePath(a)) }))),
    })),
  );

  const piece = isId(peca) ? (pieces ?? []).find((p) => p.id === peca) : undefined;
  const request = !piece && isId(pedido) ? (requests ?? []).find((r) => r.id === pedido) : undefined;
  const contexto = piece ? { tipo: "peca" as const, id: piece.id, titulo: `${piece.codigo} · ${piece.title}` } : request ? { tipo: "pedido" as const, id: request.id, titulo: request.titulo } : null;
  const spaceId = piece?.space_id ?? request?.workspace_id ?? null;
  const tz = spaces[0]?.timezone ?? "America/Sao_Paulo";

  return (
    <>
      <ChatThread messages={messages} tz={tz} esperando={esperandoHermes(msgs)} temNova={msgs.some((m) => m.autor === "hermes" && !m.lida_pelo_erick)} />
      <ChatComposer key={contexto?.id ?? "livre"} contexto={contexto} spaces={spaces.map(({ id, name, slug }) => ({ id, name, slug }))} spaceId={spaceId} />
    </>
  );
}
