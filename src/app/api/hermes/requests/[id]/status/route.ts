import { bad, hermesRoute, isUuid, readJson } from "@/lib/hermes-api";
import { isStatus, STATUSES } from "@/lib/requests";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/hermes/requests/:id/status  {status, message?}
export const POST = hermesRoute(async (req, { db }, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad("id inválido");
  const body = await readJson(req);
  if (!body) return bad("Corpo JSON inválido");
  if (!isStatus(body.status)) return bad(`status deve ser ${STATUSES.map((s) => s.value).join(", ")}`);
  const message = typeof body.message === "string" ? body.message.trim() : "";

  const { data, error } = await db.from("requests").update({ status: body.status }).eq("id", id).select("*").maybeSingle();
  if (error) return bad(error.message, 500);
  if (!data) return bad("Pedido não encontrado", 404);
  if (message) await db.from("request_messages").insert({ request_id: id, autor: "hermes", texto: message.slice(0, 20000) });
  return Response.json({ request: data });
});
