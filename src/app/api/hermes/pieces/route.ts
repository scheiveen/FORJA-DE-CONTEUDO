import { addEvent } from "@/lib/data";
import { stageOnSave } from "@/lib/revisor";
import { bad, hermesRoute, isUuid, readJson } from "@/lib/hermes-api";
import { normalizePieceInput, pickStage, STAGE_WAITING, zernioIds } from "@/lib/pieces";
import type { DB } from "@/lib/data";
import { parsePlano, scriptOnSave } from "@/lib/plano";
import { STAGE_SCRIPT } from "@/lib/pieces";
import { versionRows, type Snapshot } from "@/lib/versions";

/** Grava v1, v2… quando mídia, legenda ou capa mudam. Falha aqui não desfaz o envio (só perde a versão). */
async function saveVersions(db: DB, pieceId: string, before: Snapshot | null, after: Snapshot, sent: Partial<Snapshot>, message: string | null) {
  const { data: last } = await db.from("piece_versions").select("n").eq("piece_id", pieceId).order("n", { ascending: false }).limit(1).maybeSingle();
  const rows = versionRows({ before, after, sent, lastN: last?.n ?? 0, message });
  if (!rows.length) return null;
  const { error } = await db.from("piece_versions").insert(rows.map((r) => ({ ...r, media: r.media as never, piece_id: pieceId })));
  return error ? null : rows.at(-1)!.n;
}

// GET /api/hermes/pieces?space=rush&from=ISO&to=ISO&stage=...&external_id=...&codigo=RE01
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
  const codigo = url.searchParams.get("codigo");
  if (codigo) q = q.eq("codigo", codigo.trim().toUpperCase());
  const { data, error } = await q;
  if (error) return bad(error.message, 500);
  return Response.json({ pieces: data });
});

// POST /api/hermes/pieces — cria ou atualiza (por id, ou por space + external_id)
export const POST = hermesRoute(async (req, { db }) => {
  const body = await readJson(req);
  if (!body) return bad("Corpo JSON inválido");

  let existing: { id: string; space_id: string; zernio_post_ids: unknown; adjustment_requested_at: string | null; adjustment_source: string | null; media: unknown; caption: string; cover_url: string | null } | null = null;
  let spaceId: string | null = null;

  if (body.space_id !== undefined) {
    if (!isUuid(body.space_id)) return bad("space_id inválido");
    spaceId = body.space_id;
  } else if (typeof body.space === "string") {
    const { data: s } = await db.from("spaces").select("id").eq("slug", body.space).maybeSingle();
    if (!s) return bad(`Espaço "${body.space}" não existe`, 404);
    spaceId = s.id;
  }

  const cols = "id, space_id, zernio_post_ids, adjustment_requested_at, adjustment_source, media, caption, cover_url";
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
  // plano do roteiro (opcional): null apaga
  let plano: { plano?: never } = {};
  if (body.plano === null) plano = { plano: null as never };
  else if (body.plano !== undefined) {
    const p = parsePlano(body.plano);
    if (!p.ok) return bad(p.error);
    plano = { plano: p.value as never };
  }
  // revisor desligado no espaço: Revisão pula direto para aprovação
  const skip = stageOnSave(parsed.value.stage, space.review_enabled);
  // roteiro: o espaço que não exige aprovação manda a peça com plano direto para Produção
  const script = scriptOnSave(parsed.value.stage, !!body.plano, space.require_script_approval);
  const roteiro =
    parsed.value.stage !== STAGE_SCRIPT ? {} : script.skipped ? { stage: pickStage(space.stages, script.stage!), roteiro_aprovado_em: new Date().toISOString() } : { roteiro_aprovado_em: null };
  const value = { ...parsed.value, media: parsed.value.media as never, ...(skip.skipped ? { stage: pickStage(space.stages, skip.stage!) } : {}), ...plano, ...roteiro };
  // roteiro refeito depois de um "Mudar": o plano novo já resolve o ajuste de roteiro
  const resolve = body.resolve_adjustment === true || (!!body.plano && existing?.adjustment_source === "roteiro");
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) || null : null;

  if (existing) {
    const { data, error } = await db
      .from("pieces")
      .update({ ...value, space_id: space.id, ...(resolve ? { adjustment_requested_at: null } : {}) })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) return bad(error.message, 500);
    await addEvent(db, existing.id, "updated", typeof body.message === "string" ? body.message : "Atualizada pelo Hermes", { fields: [...Object.keys(parsed.value), ...Object.keys(plano)] }, "hermes");
    if (skip.skipped) await addEvent(db, existing.id, "review_skipped", "Revisor desligado no espaço: foi direto para aprovação", {}, "hermes");
    if (script.skipped) await addEvent(db, existing.id, "script_skipped", "Espaço não exige aprovação de roteiro: foi direto para Produção", {}, "hermes");
    if (resolve && existing.adjustment_requested_at) await addEvent(db, existing.id, "adjustment_resolved", "Ajuste resolvido pelo Hermes", {}, "hermes");
    const version = await saveVersions(db, existing.id, existing, data, parsed.value, message);
    const scheduled = Object.keys(zernioIds(existing.zernio_post_ids));
    return Response.json({
      piece: data,
      created: false,
      ...(version ? { version } : {}),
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
  if (skip.skipped) await addEvent(db, data.id, "review_skipped", "Revisor desligado no espaço: foi direto para aprovação", {}, "hermes");
  if (script.skipped) await addEvent(db, data.id, "script_skipped", "Espaço não exige aprovação de roteiro: foi direto para Produção", {}, "hermes");
  const version = await saveVersions(db, data.id, null, data, parsed.value, message);
  return Response.json({ piece: data, created: true, ...(version ? { version } : {}) }, { status: 201 });
});
