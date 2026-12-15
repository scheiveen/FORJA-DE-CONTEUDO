import { STAGE_SCRIPT, STAGE_WAITING } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { novidades } from "@/lib/novidades";

// GET /api/painel/novidades — o painel consulta a cada 10 s (sessão + RLS).
// versao muda quando algo da tela muda (etapas, pedidos, alertas, chat); eventos viram notificação no aparelho.
export async function GET() {
  const db = await createClient();
  const { data: auth } = await db.auth.getClaims();
  if (!auth?.claims) return Response.json({ error: "sem sessão" }, { status: 401 });
  const [piece, req, aguardando, pedidos, alertas, chat, roteiros] = await Promise.all([
    db.from("pieces").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("requests").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("pieces").select("id, codigo, title, updated_at").eq("stage", STAGE_WAITING).limit(50),
    db.from("requests").select("id, titulo, updated_at").eq("status", "aguardando_erick").limit(50),
    db.from("alerts").select("id, mensagem").is("resolvido_em", null).limit(50),
    db.from("chat_messages").select("id, autor, texto, lida_pelo_hermes, lida_pelo_erick").order("created_at", { ascending: false }).limit(20),
    db.from("pieces").select("id, codigo, title, updated_at").eq("stage", STAGE_SCRIPT).not("plano", "is", null).is("adjustment_requested_at", null).limit(50),
  ]);
  return Response.json(
    novidades({
      pieceAt: piece.data?.updated_at ?? null,
      requestAt: req.data?.updated_at ?? null,
      aguardando: aguardando.data ?? [],
      roteiros: roteiros.data ?? [],
      pedidos: pedidos.data ?? [],
      alertas: alertas.data ?? [],
      chat: chat.data ?? [],
    }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
