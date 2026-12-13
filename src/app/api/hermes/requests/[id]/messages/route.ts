import { bad, hermesRoute, isUuid, readJson } from "@/lib/hermes-api";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/hermes/requests/:id/messages  {texto}
export const POST = hermesRoute(async (req, { db }, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad("id inválido");
  const body = await readJson(req);
  const texto = typeof body?.texto === "string" ? body.texto.trim() : "";
  if (!texto) return bad("texto é obrigatório");
  const { data: request } = await db.from("requests").select("id").eq("id", id).maybeSingle();
  if (!request) return bad("Pedido não encontrado", 404);
  const { data, error } = await db.from("request_messages").insert({ request_id: id, autor: "hermes", texto: texto.slice(0, 20000) }).select("*").single();
  if (error) return bad(error.message, 500);
  return Response.json({ message: data }, { status: 201 });
});
