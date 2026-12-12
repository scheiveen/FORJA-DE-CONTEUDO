import { bad, hermesRoute } from "@/lib/hermes-api";

// GET /api/hermes/ajustes — peças com ajuste pedido e ainda não resolvido
export const GET = hermesRoute(async (_req, { db }) => {
  const { data, error } = await db
    .from("pieces")
    .select("id, external_id, title, stage, format, platforms, mode, scheduled_at, caption, media, cover_url, adjustment_note, adjustment_requested_at, space:spaces(slug, name)")
    .not("adjustment_requested_at", "is", null)
    .order("adjustment_requested_at", { ascending: true });
  if (error) return bad(error.message, 500);
  return Response.json({ ajustes: data });
});
