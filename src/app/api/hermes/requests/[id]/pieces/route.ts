import { bad, hermesRoute, isUuid, readJson } from "@/lib/hermes-api";
import { addPieceId } from "@/lib/requests";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/hermes/requests/:id/pieces  {piece_id} — vincula uma peça já criada (mesmo espaço do pedido)
export const POST = hermesRoute(async (req, { db }, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad("id inválido");
  const body = await readJson(req);
  if (!isUuid(body?.piece_id)) return bad("piece_id (uuid) é obrigatório");
  const [{ data: request }, { data: piece }] = await Promise.all([
    db.from("requests").select("id, workspace_id, piece_ids").eq("id", id).maybeSingle(),
    db.from("pieces").select("id, space_id").eq("id", body.piece_id).maybeSingle(),
  ]);
  if (!request) return bad("Pedido não encontrado", 404);
  if (!piece) return bad("Peça não encontrada", 404);
  if (piece.space_id !== request.workspace_id) return bad("A peça é de outro espaço que o do pedido", 409);
  // shortcut: lê e grava piece_ids sem trava; duas chamadas simultâneas no mesmo pedido podem perder um vínculo. Se o Hermes passar a vincular em paralelo, trocar por função SQL com array_append.
  const { data, error } = await db.from("requests").update({ piece_ids: addPieceId(request.piece_ids, piece.id) }).eq("id", id).select("*").single();
  if (error) return bad(error.message, 500);
  return Response.json({ request: data });
});
