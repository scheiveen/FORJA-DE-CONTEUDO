import "server-only";
import { addEvent, makeSigner, type DB } from "./data";
import { inferMediaType, parseMedia, type ResolvedMedia } from "./media";
import { pickStage, STAGE_SCHEDULED, zernioIds } from "./pieces";
import { buildZernioPost, createZernioPost, ZernioPayloadError, type Platform } from "./zernio";
import { uploadStorageRefs, ZernioUploadError } from "./zernio-media";

export type ApproveResult = { ok: boolean; message: string };

// Signed URL curta só para o servidor ler o arquivo do Storage e copiar para o Zernio (ver zernio-media.ts).
const READ_URL_TTL = 15 * 60;

/** Aprova a peça: cria um post no Zernio por plataforma (idempotente) e marca Agendado. */
export async function approvePieceCore(db: DB, pieceId: string, apiKey: string | undefined): Promise<ApproveResult> {
  if (!apiKey) return { ok: false, message: "ZERNIO_API_KEY não está configurada no servidor. Nada foi enviado ao Zernio." };

  const { data: piece, error } = await db.from("pieces").select("*, space:spaces(*)").eq("id", pieceId).maybeSingle();
  if (error || !piece) return { ok: false, message: "Peça não encontrada." };
  const space = piece.space as unknown as NonNullable<typeof piece.space>;

  const ids = zernioIds(piece.zernio_post_ids);
  const todo = (piece.platforms as Platform[]).filter((p) => !ids[p]);
  if (!todo.length) return { ok: true, message: "Já estava agendada no Zernio." };

  const media = parseMedia(piece.media);
  const build = (m: ResolvedMedia[], coverUrl: string | null) =>
    todo.map((platform) => ({ platform, ...buildZernioPost({ piece, space, platform, media: m, coverUrl }) }));

  // valida o payload antes de subir qualquer arquivo: se uma plataforma tem erro, nada sai
  const asIs = media.map((m) => ({ type: m.type ?? inferMediaType(m.url), url: m.url }));
  try {
    build(asIs, piece.cover_url);
  } catch (e) {
    if (e instanceof ZernioPayloadError) return { ok: false, message: e.message };
    throw e;
  }

  // storage:// → upload no Zernio (URL pública dele, não expira); https:// externo passa como está
  let built: ReturnType<typeof build>;
  try {
    const all = [piece.cover_url, ...media.map((m) => m.url)];
    const sign = await makeSigner(db, all, READ_URL_TTL);
    const uploaded = await uploadStorageRefs(all, sign, apiKey);
    if (uploaded.size) await addEvent(db, piece.id, "zernio_media", `${uploaded.size} arquivo(s) enviado(s) ao Zernio`, { urls: Object.fromEntries(uploaded) });
    const cover = piece.cover_url ? (uploaded.get(piece.cover_url) ?? piece.cover_url) : null;
    built = build(asIs.map((m) => ({ ...m, url: uploaded.get(m.url) ?? m.url })), cover);
  } catch (e) {
    if (e instanceof ZernioUploadError) return { ok: false, message: `A mídia não foi para o Zernio: ${e.message}. Nada foi agendado.` };
    if (e instanceof ZernioPayloadError) return { ok: false, message: e.message };
    throw e;
  }

  const errors: string[] = [];
  for (const b of built) {
    const r = await createZernioPost(b.body, b.requestId, apiKey);
    if (r.ok) {
      ids[b.platform] = r.id;
      await addEvent(db, piece.id, "zernio_scheduled", `Agendado no Zernio (${b.platform})`, { platform: b.platform, post_id: r.id, scheduledFor: b.body.scheduledFor, status: r.status ?? null });
    } else {
      errors.push(`${b.platform}: ${r.error}`);
      await addEvent(db, piece.id, "zernio_error", r.error, { platform: b.platform, http_status: r.httpStatus ?? null });
    }
  }

  const allDone = (piece.platforms as Platform[]).every((p) => ids[p]);
  const stages = space.stages ?? [];
  await db
    .from("pieces")
    .update({
      zernio_post_ids: ids,
      ...(allDone ? { stage: pickStage(stages, STAGE_SCHEDULED), approved_at: new Date().toISOString(), adjustment_requested_at: null } : {}),
    })
    .eq("id", piece.id);
  if (allDone) await addEvent(db, piece.id, "approved", "Aprovada");

  if (errors.length) return { ok: false, message: `Erro no Zernio — ${errors.join(" | ")}` };
  return { ok: true, message: `Agendada no Zernio (${built.map((b) => b.platform).join(" + ")}).` };
}
