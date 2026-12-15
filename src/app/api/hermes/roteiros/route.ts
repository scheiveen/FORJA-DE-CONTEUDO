import { bad, hermesRoute } from "@/lib/hermes-api";
import { STAGE_ADJUST, STAGE_SCRIPT } from "@/lib/pieces";
import { PLANO_STATUS, planoStatus, type PlanoStatus } from "@/lib/plano";

// GET /api/hermes/roteiros?status=aprovado|ajuste|pendente&space=rush
// aprovado = pode renderizar (roteiro aprovado, peça em Produção); ajuste = o Erick pediu mudança; pendente = esperando o Erick.
export const GET = hermesRoute(async (req, { db }) => {
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  if (status && !PLANO_STATUS.includes(status as PlanoStatus)) return bad(`status deve ser ${PLANO_STATUS.join(", ")}`);

  let q = db
    .from("pieces")
    .select("id, external_id, codigo, title, stage, format, mode, platforms, scheduled_at, caption, plano, adjustment_note, adjustment_requested_at, adjustment_source, roteiro_aprovado_em, updated_at, space:spaces!inner(slug, name, timezone)")
    .not("plano", "is", null)
    .in("stage", [STAGE_SCRIPT, STAGE_ADJUST])
    .order("updated_at", { ascending: true })
    .limit(200);
  const space = url.searchParams.get("space");
  if (space) q = q.eq("space.slug", space);
  const { data, error } = await q;
  if (error) return bad(error.message, 500);

  const roteiros = data
    .map((p) => {
      const s = planoStatus(p);
      // nota e data do ajuste só quando o pedido é sobre o roteiro
      const ajuste = s === "ajuste";
      const { adjustment_source: _source, ...rest } = p;
      void _source;
      return { ...rest, status: s, adjustment_note: ajuste ? p.adjustment_note : null, adjustment_requested_at: ajuste ? p.adjustment_requested_at : null };
    })
    .filter((p) => p.status && (!status || p.status === status));
  return Response.json({ roteiros });
});
