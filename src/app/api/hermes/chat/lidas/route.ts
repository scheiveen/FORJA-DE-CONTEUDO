import { parseIds } from "@/lib/chat";
import { bad, hermesRoute, readJson } from "@/lib/hermes-api";

// POST /api/hermes/chat/lidas {ids:[...]} — marca mensagens do Erick como lidas pelo Hermes
export const POST = hermesRoute(async (req, { db }) => {
  const ids = parseIds(await readJson(req));
  if (!ids.ok) return bad(ids.error);
  const { data, error } = await db.from("chat_messages").update({ lida_pelo_hermes: true }).in("id", ids.value).eq("autor", "erick").select("id");
  if (error) return bad(error.message, 500);
  return Response.json({ lidas: data.map((m) => m.id) });
});
