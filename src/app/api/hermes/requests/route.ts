import { makeSigner } from "@/lib/data";
import { bad, hermesRoute } from "@/lib/hermes-api";
import { storagePath } from "@/lib/media";
import { parseStatusFilter } from "@/lib/requests";

// Anexos do Storage vão com signed URL para o Hermes baixar (6h).
const ANEXO_TTL = 6 * 3600;

// GET /api/hermes/requests?status=na_fila[,em_producao]&space=rush — urgentes primeiro, depois os mais antigos
export const GET = hermesRoute(async (req, { db }) => {
  const url = new URL(req.url);
  const status = parseStatusFilter(url.searchParams.get("status"));
  if (!status.ok) return bad(status.error);
  let q = db
    .from("requests")
    .select("*, space:spaces(slug, name, timezone), messages:request_messages(id, autor, texto, created_at)")
    .order("prioridade", { ascending: false }) // "urgente" > "normal"
    .order("created_at", { ascending: true })
    .order("created_at", { referencedTable: "messages", ascending: true })
    .limit(200);
  if (status.value.length) q = q.in("status", status.value);
  const space = url.searchParams.get("space");
  if (space) {
    const { data: s } = await db.from("spaces").select("id").eq("slug", space).maybeSingle();
    if (!s) return bad(`Espaço "${space}" não existe`, 404);
    q = q.eq("workspace_id", s.id);
  }
  const { data, error } = await q;
  if (error) return bad(error.message, 500);
  const sign = await makeSigner(db, data.flatMap((r) => r.anexos), ANEXO_TTL);
  const requests = await Promise.all(data.map(async (r) => ({ ...r, anexos_urls: await Promise.all(r.anexos.map((a) => sign(storagePath(a)))) })));
  return Response.json({ requests });
});
