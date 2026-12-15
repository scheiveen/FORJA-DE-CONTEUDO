import { addEvent } from "@/lib/data";
import { bad, hermesRoute, isUuid, readJson } from "@/lib/hermes-api";
import { isLeitura } from "@/lib/resultados";

type Ctx = { params: Promise<{ id: string }> };
const FIELDS = ["views", "reach", "likes", "comments", "saves", "shares", "avg_watch_seconds", "completion_rate", "engagement_rate"] as const;

// POST /api/hermes/pieces/:id/metricas  {platform, views, reach, ..., leitura?}  ou  {metrics: [{platform, ...}]}
// leitura: "48h" (padrão) ou "7d". Reenviar a mesma leitura substitui; leituras diferentes ficam lado a lado.
export const POST = hermesRoute(async (req, { db }, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad("id inválido");
  const body = await readJson(req);
  if (!body) return bad("Corpo JSON inválido");
  const { data: piece } = await db.from("pieces").select("id").eq("id", id).maybeSingle();
  if (!piece) return bad("Peça não encontrada", 404);

  const list = Array.isArray(body.metrics) ? (body.metrics as Record<string, unknown>[]) : [body];
  const rows = [];
  for (const m of list) {
    if (m.platform !== "instagram" && m.platform !== "youtube") return bad("platform deve ser instagram ou youtube");
    const leitura = m.leitura ?? body.leitura ?? "48h";
    if (!isLeitura(leitura)) return bad("leitura deve ser 48h ou 7d");
    const now = new Date().toISOString();
    const row: Record<string, unknown> = { piece_id: id, platform: m.platform, leitura, source: "hermes", fetched_at: now, lido_em: now, raw: (m.raw ?? null) as never };
    for (const f of FIELDS) {
      if (m[f] === undefined || m[f] === null) continue;
      const n = Number(m[f]);
      if (!Number.isFinite(n)) return bad(`${f} deve ser número`);
      row[f] = n;
    }
    rows.push(row);
  }
  const { data, error } = await db.from("piece_metrics").upsert(rows as never, { onConflict: "piece_id,platform,leitura" }).select("*");
  if (error) return bad(error.message, 500);
  await addEvent(db, id, "metrics", `Métricas gravadas (${rows.map((r) => r.platform).join(", ")})`, {}, "hermes");
  return Response.json({ metrics: data });
});
