import { bad, hermesRoute } from "@/lib/hermes-api";

// GET /api/hermes/alertas?notificado=false&aberto=true — alertas de saúde, mais novos primeiro
export const GET = hermesRoute(async (req, { db }) => {
  const url = new URL(req.url);
  let q = db.from("alerts").select("*, space:spaces(slug, name), piece:pieces(title)").order("criado_em", { ascending: false }).limit(100);
  const n = url.searchParams.get("notificado");
  if (n === "true" || n === "false") q = q.eq("notificado", n === "true");
  else if (n !== null) return bad("notificado deve ser true ou false");
  const ab = url.searchParams.get("aberto");
  if (ab === "true") q = q.is("resolvido_em", null);
  if (ab === "false") q = q.not("resolvido_em", "is", null);
  const { data, error } = await q;
  if (error) return bad(error.message, 500);
  return Response.json({ alertas: data });
});
