import { after } from "next/server";
import { addEvent, type DB } from "@/lib/data";
import { runReview } from "@/lib/review-flow";
import { getReviewer } from "@/lib/revisor";
import { STAGE_REVIEW } from "@/lib/revisor/decide";
import { bad, hermesRoute, isUuid, readJson } from "@/lib/hermes-api";
import { normalizePieceInput, pickStage, STAGE_WAITING, zernioIds } from "@/lib/pieces";

// a revisão roda depois da resposta (after), dentro do limite de 60 s da Vercel Hobby
export const maxDuration = 60;

// shortcut: duas atualizações seguidas da mesma peça em Revisão disparam duas revisões; a segunda vê a etapa já mudada e só registra o parecer. Trocar por fila se o Hermes passar a mandar rajadas.
function reviewLater(db: DB, piece: { id: string; stage: string }) {
  if (piece.stage === STAGE_REVIEW) after(() => runReview(db, piece.id, getReviewer()).then(() => undefined));
}

// GET /api/hermes/pieces?space=rush&from=ISO&to=ISO&stage=...&external_id=...
export const GET = hermesRoute(async (req, { db }) => {
  const url = new URL(req.url);
  let q = db.from("pieces").select("*, space:spaces(slug, name, timezone)").order("scheduled_at", { ascending: true, nullsFirst: false }).limit(200);
  const space = url.searchParams.get("space");
  if (space) {
    const { data: s } = await db.from("spaces").select("id").eq("slug", space).maybeSingle();
    if (!s) return bad(`Espaço "${space}" não existe`, 404);
    q = q.eq("space_id", s.id);
  }
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (from) q = q.gte("scheduled_at", from);
  if (to) q = q.lt("scheduled_at", to);
  const stage = url.searchParams.get("stage");
  if (stage) q = q.eq("stage", stage);
  const ext = url.searchParams.get("external_id");
  if (ext) q = q.eq("external_id", ext);
  const { data, error } = await q;
  if (error) return bad(error.message, 500);
  return Response.json({ pieces: data });
});

// POST /api/hermes/pieces — cria ou atualiza (por id, ou por space + external_id)
export const POST = hermesRoute(async (req, { db }) => {
  const body = await readJson(req);
  if (!body) return bad("Corpo JSON inválido");

  let existing: { id: string; space_id: string; zernio_post_ids: unknown; adjustment_requested_at: string | null } | null = null;
  let spaceId: string | null = null;

  if (body.space_id !== undefined) {
    if (!isUuid(body.space_id)) return bad("space_id inválido");
    spaceId = body.space_id;
  } else if (typeof body.space === "string") {
    const { data: s } = await db.from("spaces").select("id").eq("slug", body.space).maybeSingle();
    if (!s) return bad(`Espaço "${body.space}" não existe`, 404);
    spaceId = s.id;
  }

  const cols = "id, space_id, zernio_post_ids, adjustment_requested_at";
  if (body.id !== undefined) {
    if (!isUuid(body.id)) return bad("id inválido");
    const { data } = await db.from("pieces").select(cols).eq("id", body.id).maybeSingle();
    if (!data) return bad("Peça não encontrada", 404);
    existing = data;
  } else if (typeof body.external_id === "string" && body.external_id && spaceId) {
    const { data } = await db.from("pieces").select(cols).eq("space_id", spaceId).eq("external_id", body.external_id).maybeSingle();
    existing = data;
  }

  const targetSpace = spaceId ?? existing?.space_id;
  if (!targetSpace) return bad("Informe space (slug) ou space_id");
  const { data: space } = await db.from("spaces").select("*").eq("id", targetSpace).maybeSingle();
  if (!space) return bad("Espaço não encontrado", 404);

  const parsed = normalizePieceInput(body, { partial: !!existing, timezone: space.timezone, stages: space.stages });
  if (!parsed.ok) return bad(parsed.error);
  const value = { ...parsed.value, media: parsed.value.media as never };
  const resolve = body.resolve_adjustment === true;

  if (existing) {
    const { data, error } = await db
      .from("pieces")
      .update({ ...value, space_id: space.id, ...(resolve ? { adjustment_requested_at: null } : {}) })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) return bad(error.message, 500);
    await addEvent(db, existing.id, "updated", typeof body.message === "string" ? body.message : "Atualizada pelo Hermes", { fields: Object.keys(parsed.value) }, "hermes");
    if (resolve && existing.adjustment_requested_at) await addEvent(db, existing.id, "adjustment_resolved", "Ajuste resolvido pelo Hermes", {}, "hermes");
    reviewLater(db, data);
    const scheduled = Object.keys(zernioIds(existing.zernio_post_ids));
    return Response.json({
      piece: data,
      created: false,
      ...(scheduled.length ? { warning: `Peça já agendada no Zernio (${scheduled.join(", ")}). Mudanças aqui não alteram o post agendado.` } : {}),
    });
  }

  const stage = value.stage ?? pickStage(space.stages, (parsed.value.media?.length ?? 0) > 0 ? STAGE_WAITING : (space.stages[0] ?? STAGE_WAITING));
  const { data, error } = await db
    .from("pieces")
    .insert({ ...value, title: value.title!, stage, space_id: space.id })
    .select("*")
    .single();
  if (error) return bad(error.code === "23505" ? "Já existe peça com esse external_id neste espaço" : error.message, error.code === "23505" ? 409 : 500);
  await addEvent(db, data.id, "created", typeof body.message === "string" ? body.message : "Criada pelo Hermes", {}, "hermes");
  reviewLater(db, data);
  return Response.json({ piece: data, created: true }, { status: 201 });
});
