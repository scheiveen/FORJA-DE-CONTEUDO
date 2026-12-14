import { bad, hermesRoute, isUuid, readJson } from "@/lib/hermes-api";
import { applyReview } from "@/lib/review-flow";
import { parseReviewPayload } from "@/lib/revisor";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/hermes/pieces/:id/review  {nota, aprovado?, problemas[{tipo, segundo?, descricao}], sugestoes[], medidas{}, revisor?, versao?, resumo?}
export const POST = hermesRoute(async (req, { db }, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad("id inválido");
  const body = await readJson(req);
  if (!body) return bad("Corpo JSON inválido");
  const { data: piece } = await db.from("pieces").select("id, stage, updated_at, zernio_post_ids, review_round, space:spaces(stages, review_min_score, review_criteria, review_max_rounds)").eq("id", id).maybeSingle();
  if (!piece) return bad("Peça não encontrada", 404);
  const space = piece.space as unknown as { stages: string[]; review_min_score: number; review_criteria: string | null; review_max_rounds: number };
  const parsed = parseReviewPayload(body, Number(space.review_min_score ?? 7));
  if (!parsed.ok) return bad(parsed.error);
  // versao = updated_at que veio em /revisoes/pendentes; se a peça mudou depois, o parecer é de outra versão
  if (parsed.value.versao && Date.parse(parsed.value.versao) !== Date.parse(piece.updated_at))
    return bad("A peça mudou depois desta revisão (versao diferente). Baixe de novo em /api/hermes/revisoes/pendentes.", 409);
  const out = await applyReview(db, piece, space, parsed.value);
  return Response.json(out, { status: 201 });
});
