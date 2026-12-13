import { bad, hermesRoute, isUuid } from "@/lib/hermes-api";
import { runReview } from "@/lib/review-flow";
import { getReviewer } from "@/lib/revisor";

export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

// POST /api/hermes/pieces/:id/revisar — roda o revisor agora e responde com o resultado.
// Para vídeo grande: se der "tempo esgotado", chame de novo; o upload já feito é reaproveitado.
export const POST = hermesRoute(async (_req, { db }, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad("id inválido");
  const run = await runReview(db, id, getReviewer(), { force: true, actor: "hermes" });
  if (run.message === "Peça não encontrada.") return bad(run.message, 404);
  const { data: piece } = await db.from("pieces").select("id, stage, adjustment_note").eq("id", id).maybeSingle();
  const { data: review } = run.reviewId ? await db.from("piece_reviews").select("*").eq("id", run.reviewId).maybeSingle() : { data: null };
  return Response.json({ ...run, piece, review });
});
