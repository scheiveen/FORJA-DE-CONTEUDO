import { bad, hermesRoute } from "@/lib/hermes-api";

// GET /api/hermes/revisoes?piece_id=…&aprovado=false — pareceres do revisor, mais recentes primeiro
export const GET = hermesRoute(async (req, { db }) => {
  const url = new URL(req.url);
  let q = db
    .from("piece_reviews")
    .select("id, piece_id, status, nota, aprovado, problemas, sugestoes, resumo, erro, min_score, model, created_at, piece:pieces(title, stage)")
    .order("created_at", { ascending: false })
    .limit(100);
  const pieceId = url.searchParams.get("piece_id");
  if (pieceId) q = q.eq("piece_id", pieceId);
  const ap = url.searchParams.get("aprovado");
  if (ap === "true" || ap === "false") q = q.eq("aprovado", ap === "true");
  const { data, error } = await q;
  if (error) return bad(error.message, 500);
  return Response.json({ reviews: data });
});
