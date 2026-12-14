import { bad, hermesRoute } from "@/lib/hermes-api";

// GET /api/hermes/ajustes — peças com ajuste pedido e ainda não resolvido.
// adjustment_source: "erick" (painel) ou "revisor" (parecer reprovado, rodada review_round de space.review_max_rounds)
export const GET = hermesRoute(async (_req, { db }) => {
  const { data, error } = await db
    .from("pieces")
    .select("id, external_id, title, stage, format, platforms, mode, scheduled_at, caption, media, cover_url, adjustment_note, adjustment_requested_at, adjustment_source, review_round, space:spaces(slug, name, review_max_rounds)")
    .not("adjustment_requested_at", "is", null)
    .order("adjustment_requested_at", { ascending: true });
  if (error) return bad(error.message, 500);
  return Response.json({ ajustes: data });
});
