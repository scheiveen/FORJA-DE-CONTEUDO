import { hermesRoute } from "@/lib/hermes-api";
import { isProvider, LEITURAS_POR_MINUTO } from "@/lib/integracoes";
import { segredoDoEspaco } from "@/lib/integracoes-server";

type Ctx = { params: Promise<{ slug: string; provider: string }> };

// GET /api/hermes/spaces/:slug/integracoes/:provider/segredo — a chave do cliente, só para o Hermes.
// Toda leitura fica em integration_events (acao "leitura"); mais de LEITURAS_POR_MINUTO por minuto = 429.
export const GET = hermesRoute(async (_req, { db, tokenName }, ctx: Ctx) => {
  const { slug, provider } = await ctx.params;
  if (!isProvider(provider)) return Response.json({ error: "provedor inválido (zernio, elevenlabs, heygen, higgsfield)" }, { status: 400 });
  const { data: space } = await db.from("spaces").select("id").eq("slug", slug).maybeSingle();
  if (!space) return Response.json({ error: "espaço não existe" }, { status: 404 });

  const { count, error: cErr } = await db
    .from("integration_events")
    .select("id", { count: "exact", head: true })
    .eq("space_id", space.id)
    .eq("provider", provider)
    .eq("acao", "leitura")
    .gte("created_at", new Date(Date.now() - 60_000).toISOString());
  if (cErr) return Response.json({ error: cErr.message }, { status: 500 });
  if ((count ?? 0) >= LEITURAS_POR_MINUTO) {
    await db.from("integration_events").insert({ space_id: space.id, provider, acao: "leitura", ator: `api:${tokenName}`, ok: false, detalhe: "limite de taxa" });
    return Response.json({ error: `limite de ${LEITURAS_POR_MINUTO} leituras por minuto; guarde a chave em memória durante o trabalho` }, { status: 429, headers: { "Retry-After": "60" } });
  }

  const valor = await segredoDoEspaco(space.id, provider, db);
  await db.from("integration_events").insert({ space_id: space.id, provider, acao: "leitura", ator: `api:${tokenName}`, ok: !!valor, detalhe: valor ? null : "sem integração" });
  if (!valor) return Response.json({ error: `o espaço ${slug} não tem ${provider} conectado` }, { status: 404 });
  const { data: row } = await db.from("space_integrations").select("meta").eq("space_id", space.id).eq("provider", provider).maybeSingle();
  return Response.json({ provider, segredo: valor, meta: row?.meta ?? {} }, { headers: { "Cache-Control": "no-store" } });
});
