import { bad, hermesRoute, isUuid } from "@/lib/hermes-api";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/hermes/alertas/:id/notificado — Hermes avisou no Telegram
export const POST = hermesRoute(async (_req, { db }, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad("id inválido");
  const { data, error } = await db.from("alerts").update({ notificado: true }).eq("id", id).select("*").maybeSingle();
  if (error) return bad(error.message, 500);
  if (!data) return bad("Alerta não encontrado", 404);
  return Response.json({ alerta: data });
});
