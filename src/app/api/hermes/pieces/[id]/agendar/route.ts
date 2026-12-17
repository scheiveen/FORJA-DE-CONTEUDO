import { schedulePieceCore } from "@/lib/approve";
import { bad, hermesRoute, isUuid, readJson } from "@/lib/hermes-api";
import { zernioKeyForPiece } from "@/lib/integracoes-server";

// copia a mídia do Storage para o Zernio, como o Aprovar do painel
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

// POST /api/hermes/pieces/:id/agendar  {scheduled_at} | {agora: true}  — o mesmo que o botão Agendar (peça em Aprovado)
export const POST = hermesRoute(async (req, { db }, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad("id inválido");
  const body = (await readJson(req)) ?? {};
  const r = await schedulePieceCore(db, id, { scheduled_at: body.scheduled_at, agora: body.agora }, await zernioKeyForPiece(db, id), "hermes");
  // erro depois de criar parte dos posts também devolve a peça como ficou
  const { data: piece } = await db.from("pieces").select("*").eq("id", id).maybeSingle();
  if (!r.ok) return Response.json({ error: r.message, ...(piece && r.status === 502 ? { piece } : {}) }, { status: r.status ?? 500 });
  return Response.json({ piece, message: r.message });
});
