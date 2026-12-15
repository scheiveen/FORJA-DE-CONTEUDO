import "server-only";
import { addEvent, makeSigner, type DB, type Piece, type Space } from "./data";
import { inferMediaType, parseMedia, type ResolvedMedia } from "./media";
import { parseScheduleInput, pickStage, STAGE_APPROVED, STAGE_SCHEDULED, zernioIds } from "./pieces";
import { buildZernioPost, buildZernioUpdates, createZernioPost, updateZernioPost, zernioChangedFields, ZernioPayloadError, type Platform } from "./zernio";
import { uploadStorageRefs, ZernioUploadError } from "./zernio-media";

/** `status` = HTTP sugerido quando `ok` é false (a API do Hermes devolve; o painel ignora). */
export type ApproveResult = { ok: boolean; message: string; status?: number };

// Signed URL curta só para o servidor ler o arquivo do Storage e copiar para o Zernio (ver zernio-media.ts).
const READ_URL_TTL = 15 * 60;

/**
 * Troca cada storage:// da peça (capa e mídias) pela URL pública do Zernio.
 * `known` = uploads já feitos (evento zernio_media): o que não mudou não sobe de novo.
 */
async function toZernioUrls(db: DB, piece: Pick<Piece, "id" | "cover_url" | "media">, apiKey: string, known = new Map<string, string>()) {
  const media = parseMedia(piece.media);
  const missing = [piece.cover_url, ...media.map((m) => m.url)].filter((u): u is string => !!u && !known.has(u));
  const sign = await makeSigner(db, missing, READ_URL_TTL);
  const uploaded = await uploadStorageRefs(missing, sign, apiKey);
  if (uploaded.size) await addEvent(db, piece.id, "zernio_media", `${uploaded.size} arquivo(s) enviado(s) ao Zernio`, { urls: Object.fromEntries(uploaded) });
  const map = new Map([...known, ...uploaded]);
  return {
    media: media.map((m) => ({ type: m.type ?? inferMediaType(m.url), url: map.get(m.url) ?? m.url })),
    cover: piece.cover_url ? (map.get(piece.cover_url) ?? piece.cover_url) : null,
  };
}

/** Uploads anteriores da peça (storage:// → URL do Zernio), do histórico. */
async function knownUploads(db: DB, pieceId: string) {
  const { data } = await db.from("piece_events").select("data").eq("piece_id", pieceId).eq("kind", "zernio_media").order("created_at");
  const map = new Map<string, string>();
  for (const e of data ?? []) {
    const urls = (e.data as { urls?: Record<string, unknown> } | null)?.urls ?? {};
    for (const [k, v] of Object.entries(urls)) if (typeof v === "string") map.set(k, v);
  }
  return map;
}

export type SyncResult =
  | { status: "skip" } // nada a sincronizar: salva normalmente
  | { status: "block"; message: string } // não salva: nada mudou nem aqui nem no Zernio
  | { status: "done"; ok: boolean; message: string; events: { kind: string; message: string; data: Record<string, unknown> }[] };

/**
 * Peça agendada editada no painel: atualiza cada post no Zernio (PUT /posts/:id) com o corpo
 * completo, antes de gravar no banco. Mídia nova sobe pelo mesmo fluxo do Aprovar.
 * `next` = peça como vai ficar depois de salvar.
 */
export async function syncScheduledCore(
  db: DB,
  before: Piece,
  next: Piece,
  space: Space,
  apiKey: string | undefined,
  now = new Date(),
): Promise<SyncResult> {
  const ids = zernioIds(before.zernio_post_ids);
  if (!Object.keys(ids).length || before.published_at) return { status: "skip" };
  // horário antigo já passou: o post provavelmente já saiu, o Zernio não deixa editar
  if (before.scheduled_at && Date.parse(before.scheduled_at) < now.getTime()) return { status: "skip" };

  const scheduled = Object.keys(ids).sort().join(",");
  if (next.space_id !== before.space_id || [...next.platforms].sort().join(",") !== scheduled)
    return { status: "block", message: "Peça já agendada no Zernio: para mudar espaço ou plataformas, use Pedir ajuste (cancela o post) e aprove de novo. Nada foi salvo." };

  const changed = zernioChangedFields(before, next);
  if (!changed.length) return { status: "skip" };
  if (!apiKey) return { status: "block", message: "A peça está agendada no Zernio e a ZERNIO_API_KEY não está configurada para atualizar o post. Nada foi salvo." };

  const build = (media: ResolvedMedia[], coverUrl: string | null) => buildZernioUpdates({ piece: next, space, postIds: ids, media, coverUrl, now });
  let updates: ReturnType<typeof build>;
  try {
    // valida antes de subir arquivo
    build(parseMedia(next.media).map((m) => ({ type: m.type ?? inferMediaType(m.url), url: m.url })), next.cover_url);
    const z = await toZernioUrls(db, next, apiKey, await knownUploads(db, before.id));
    updates = build(z.media, z.cover);
  } catch (e) {
    if (e instanceof ZernioPayloadError) return { status: "block", message: `Não dá para atualizar o post no Zernio: ${e.message} Nada foi salvo.` };
    if (e instanceof ZernioUploadError) return { status: "block", message: `A mídia nova não foi para o Zernio: ${e.message}. Nada foi salvo.` };
    throw e;
  }

  const events: Extract<SyncResult, { status: "done" }>["events"] = [];
  const errors: string[] = [];
  for (const u of updates) {
    const r = await updateZernioPost(u.postId, u.body, apiKey);
    if (r.ok) events.push({ kind: "zernio_updated", message: `Post atualizado no Zernio (${u.platform}): ${changed.join(", ")}`, data: { platform: u.platform, post_id: u.postId, fields: changed, scheduledFor: u.body.scheduledFor } });
    else {
      errors.push(`${u.platform}: ${r.error}`);
      events.push({ kind: "zernio_error", message: r.error, data: { platform: u.platform, post_id: u.postId, http_status: r.httpStatus ?? null, action: "update" } });
    }
  }
  if (errors.length) return { status: "done", ok: false, events, message: `Salvo no painel, mas o Zernio não atualizou — ${errors.join(" | ")}. Confira o post lá antes do horário.` };
  return { status: "done", ok: true, events, message: `Salvo e atualizado no Zernio (${updates.map((u) => u.platform).join(" + ")}).` };
}

const NO_KEY = "ZERNIO_API_KEY não está configurada no servidor. Nada foi enviado ao Zernio.";

async function loadPiece(db: DB, pieceId: string) {
  const { data: piece, error } = await db.from("pieces").select("*, space:spaces(*)").eq("id", pieceId).maybeSingle();
  if (error || !piece) return null;
  return { piece, space: piece.space as unknown as Space };
}

/**
 * Aprovar. Peça com horário: agenda no Zernio e vai para Agendado (como sempre).
 * Peça sem horário: só vai para Aprovado, sem chamar o Zernio; o horário vem depois (schedulePieceCore).
 */
export async function approvePieceCore(db: DB, pieceId: string, apiKey: string | undefined): Promise<ApproveResult> {
  const found = await loadPiece(db, pieceId);
  if (!found) return { ok: false, message: "Peça não encontrada.", status: 404 };
  const { piece, space } = found;

  if (!piece.scheduled_at && !Object.keys(zernioIds(piece.zernio_post_ids)).length) {
    if (piece.published_at) return { ok: true, message: "A peça já foi publicada." };
    if (piece.stage === STAGE_APPROVED) return { ok: true, message: "Já estava aprovada. Falta agendar." };
    const { error } = await db.from("pieces").update({ stage: STAGE_APPROVED, approved_at: new Date().toISOString(), adjustment_requested_at: null }).eq("id", piece.id);
    if (error) return { ok: false, message: error.message, status: 500 };
    await addEvent(db, piece.id, "approved", "Aprovada sem horário", { from_stage: piece.stage });
    return { ok: true, message: "Aprovada. Falta escolher o horário para agendar." };
  }
  if (!apiKey) return { ok: false, message: NO_KEY, status: 503 };
  return sendToZernio(db, piece, space, apiKey, {});
}

/**
 * Agendar uma peça Aprovada: grava o horário (ou "agora") e só então cria o post no Zernio.
 * Usado pelo botão Agendar e por POST /api/hermes/pieces/:id/agendar.
 */
export async function schedulePieceCore(
  db: DB,
  pieceId: string,
  input: { scheduled_at?: unknown; agora?: unknown },
  apiKey: string | undefined,
  actor = "erick",
): Promise<ApproveResult> {
  const found = await loadPiece(db, pieceId);
  if (!found) return { ok: false, message: "Peça não encontrada.", status: 404 };
  const { piece, space } = found;
  if (piece.stage !== STAGE_APPROVED) return { ok: false, message: `Só dá para agendar peça na etapa ${STAGE_APPROVED} (esta está em ${piece.stage}).`, status: 409 };
  const parsed = parseScheduleInput(input, space.timezone, piece.scheduled_at);
  if (!parsed.ok) return { ok: false, message: parsed.error, status: 400 };
  if (!apiKey) return { ok: false, message: NO_KEY, status: 503 };
  return sendToZernio(db, { ...piece, scheduled_at: parsed.when }, space, apiKey, { publishNow: parsed.agora, actor });
}

/** Cria um post no Zernio por plataforma (idempotente), grava o horário usado e marca Agendado. */
async function sendToZernio(db: DB, piece: Piece, space: Space, apiKey: string, opts: { publishNow?: boolean; actor?: string }): Promise<ApproveResult> {
  const actor = opts.actor ?? "erick";
  const ids = zernioIds(piece.zernio_post_ids);
  const todo = (piece.platforms as Platform[]).filter((p) => !ids[p]);
  if (!todo.length) return { ok: true, message: "Já estava agendada no Zernio." };

  const media = parseMedia(piece.media);
  const build = (m: ResolvedMedia[], coverUrl: string | null) =>
    todo.map((platform) => ({ platform, ...buildZernioPost({ piece, space, platform, media: m, coverUrl, publishNow: opts.publishNow }) }));

  // valida o payload antes de subir qualquer arquivo: se uma plataforma tem erro, nada sai
  const asIs = media.map((m) => ({ type: m.type ?? inferMediaType(m.url), url: m.url }));
  try {
    build(asIs, piece.cover_url);
  } catch (e) {
    if (e instanceof ZernioPayloadError) return { ok: false, message: e.message, status: 400 };
    throw e;
  }

  // storage:// → upload no Zernio (URL pública dele, não expira); https:// externo passa como está
  let built: ReturnType<typeof build>;
  try {
    const z = await toZernioUrls(db, piece, apiKey);
    built = build(z.media, z.cover);
  } catch (e) {
    if (e instanceof ZernioUploadError) return { ok: false, message: `A mídia não foi para o Zernio: ${e.message}. Nada foi agendado.`, status: 502 };
    if (e instanceof ZernioPayloadError) return { ok: false, message: e.message, status: 400 };
    throw e;
  }

  const errors: string[] = [];
  let sent = 0;
  for (const b of built) {
    const r = await createZernioPost(b.body, b.requestId, apiKey);
    if (r.ok) {
      ids[b.platform] = r.id;
      sent++;
      await addEvent(db, piece.id, "zernio_scheduled", opts.publishNow ? `Enviado ao Zernio para postar agora (${b.platform})` : `Agendado no Zernio (${b.platform})`, { platform: b.platform, post_id: r.id, scheduledFor: b.body.scheduledFor ?? null, publishNow: !!opts.publishNow, status: r.status ?? null }, actor);
    } else {
      errors.push(`${b.platform}: ${r.error}`);
      await addEvent(db, piece.id, "zernio_error", r.error, { platform: b.platform, http_status: r.httpStatus ?? null }, actor);
    }
  }

  const allDone = (piece.platforms as Platform[]).every((p) => ids[p]);
  const stages = space.stages ?? [];
  await db
    .from("pieces")
    .update({
      zernio_post_ids: ids,
      // horário escolhido no Agendar: só grava se algum post foi criado com ele
      ...(sent ? { scheduled_at: piece.scheduled_at } : {}),
      ...(allDone ? { stage: pickStage(stages, STAGE_SCHEDULED), approved_at: piece.approved_at ?? new Date().toISOString(), adjustment_requested_at: null } : {}),
    })
    .eq("id", piece.id);
  // peça que já estava Aprovada não ganha um segundo "Aprovada" no histórico
  if (allDone && piece.stage !== STAGE_APPROVED) await addEvent(db, piece.id, "approved", "Aprovada", {}, actor);

  if (errors.length) return { ok: false, message: `Erro no Zernio — ${errors.join(" | ")}`, status: 502 };
  const where = built.map((b) => b.platform).join(" + ");
  return { ok: true, message: opts.publishNow ? `Enviada ao Zernio para postar agora (${where}).` : `Agendada no Zernio (${where}).` };
}
