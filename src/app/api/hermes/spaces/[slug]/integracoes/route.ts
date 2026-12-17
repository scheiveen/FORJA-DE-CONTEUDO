import { hermesRoute } from "@/lib/hermes-api";
import { metaObj, PROVIDERS } from "@/lib/integracoes";

type Ctx = { params: Promise<{ slug: string }> };

// GET /api/hermes/spaces/:slug/integracoes — provedores do espaço com status e meta (nunca o segredo).
export const GET = hermesRoute(async (_req, { db }, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { data: space } = await db.from("spaces").select("id, slug, usa_chave_env, zernio_instagram_account_id, zernio_youtube_account_id").eq("slug", slug).maybeSingle();
  if (!space) return Response.json({ error: "espaço não existe" }, { status: 404 });
  const { data: rows, error } = await db.from("space_integrations").select("provider, status, meta, last_tested_at, last_error").eq("space_id", space.id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const byProvider = new Map((rows ?? []).map((r) => [r.provider, r]));
  return Response.json({
    integracoes: PROVIDERS.map((p) => {
      const r = byProvider.get(p);
      const meta = metaObj(r?.meta);
      const extra = p === "zernio" ? { instagram_account_id: space.zernio_instagram_account_id, youtube_account_id: space.zernio_youtube_account_id } : {};
      if (!r) return { provider: p, conectado: false, status: p === "zernio" && space.usa_chave_env ? "chave_do_servidor" : "ausente", meta: extra };
      return { provider: p, conectado: r.status !== "erro", status: r.status, meta: { ...meta, ...extra }, last_tested_at: r.last_tested_at, last_error: r.last_error };
    }),
  });
});
