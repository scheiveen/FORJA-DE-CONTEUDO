import { hermesRoute } from "@/lib/hermes-api";
import { metaObj, normalizarMarca } from "@/lib/integracoes";

type Ctx = { params: Promise<{ slug: string }> };

// GET /api/hermes/spaces/:slug — o espaço com as regras da marca e o resumo das integrações (sem segredo).
export const GET = hermesRoute(async (_req, { db }, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { data: space } = await db.from("spaces").select("*").eq("slug", slug).maybeSingle();
  if (!space) return Response.json({ error: "espaço não existe" }, { status: 404 });
  const { data: integ } = await db.from("space_integrations").select("provider, status, meta, last_tested_at, last_error").eq("space_id", space.id).order("provider");
  return Response.json({
    space: {
      id: space.id,
      slug: space.slug,
      name: space.name,
      timezone: space.timezone,
      stages: space.stages,
      zernio: { instagram_account_id: space.zernio_instagram_account_id, youtube_account_id: space.zernio_youtube_account_id },
      revisor: { ligado: space.review_enabled, criterios: space.review_criteria, nota_minima: Number(space.review_min_score), rodadas: space.review_max_rounds },
      exige_aprovacao_roteiro: space.require_script_approval,
      marca: normalizarMarca(space.marca),
      integracoes: (integ ?? []).map((i) => ({ ...i, meta: metaObj(i.meta) })),
    },
  });
});
