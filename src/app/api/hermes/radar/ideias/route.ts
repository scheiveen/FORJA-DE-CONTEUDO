import { bad, hermesRoute } from "@/lib/hermes-api";
import { parseIdeiasQuery } from "@/lib/radar";

// GET /api/hermes/radar/ideias?status=descartada[,virou_pedido]&dias=30 — ideias dos últimos N dias, mais recentes primeiro,
// com o motivo do descarte e o pedido criado (o Hermes usa para não repetir ideia).
export const GET = hermesRoute(async (req, { db }) => {
  const q = parseIdeiasQuery(new URL(req.url).searchParams);
  if (!q.ok) return bad(q.error);
  const desde = new Date(Date.now() - q.value.dias * 86_400_000).toISOString();
  let query = db
    .from("radar_ideas")
    .select("*, report:radar_reports(id, tipo, titulo, periodo_inicio, periodo_fim), request:requests(id, titulo, status)")
    .gte("created_at", desde)
    .order("created_at", { ascending: false })
    .limit(500);
  if (q.value.status.length) query = query.in("status", q.value.status);
  const { data, error } = await query;
  if (error) return bad(error.message, 500);
  return Response.json({ ideias: data });
});
