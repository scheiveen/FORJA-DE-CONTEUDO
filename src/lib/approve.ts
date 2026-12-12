import "server-only";
import { addEvent, makeSigner, type DB } from "./data";
import { parseMedia, resolveMedia, resolveUrl } from "./media";
import { pickStage, STAGE_SCHEDULED, zernioIds } from "./pieces";
import { buildZernioPost, createZernioPost, ZernioPayloadError, type Platform } from "./zernio";

export type ApproveResult = { ok: boolean; message: string };

// Signed URLs que o Zernio vai baixar: 7 dias (ver docs/mvp.md, "O que falta").
const ZERNIO_URL_TTL = 7 * 24 * 3600;

/** Aprova a peça: cria um post no Zernio por plataforma (idempotente) e marca Agendado. */
export async function approvePieceCore(db: DB, pieceId: string, apiKey: string | undefined): Promise<ApproveResult> {
  if (!apiKey) return { ok: false, message: "ZERNIO_API_KEY não está configurada no servidor. Nada foi enviado ao Zernio." };

  const { data: piece, error } = await db.from("pieces").select("*, space:spaces(*)").eq("id", pieceId).maybeSingle();
  if (error || !piece) return { ok: false, message: "Peça não encontrada." };
  const space = piece.space as unknown as NonNullable<typeof piece.space>;

  const media = parseMedia(piece.media);
  const sign = await makeSigner(db, [piece.cover_url, ...media.map((m) => m.url)], ZERNIO_URL_TTL);
  const resolved = await resolveMedia(media, sign);
  const cover = await resolveUrl(piece.cover_url, sign);

  const ids = zernioIds(piece.zernio_post_ids);
  const todo = (piece.platforms as Platform[]).filter((p) => !ids[p]);
  if (!todo.length) return { ok: true, message: "Já estava agendada no Zernio." };

  // monta tudo antes de enviar: se uma plataforma tem erro de payload, nada sai
  let built: { platform: Platform; requestId: string; body: ReturnType<typeof buildZernioPost>["body"] }[];
  try {
    built = todo.map((platform) => ({ platform, ...buildZernioPost({ piece, space, platform, media: resolved, coverUrl: cover }) }));
  } catch (e) {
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
