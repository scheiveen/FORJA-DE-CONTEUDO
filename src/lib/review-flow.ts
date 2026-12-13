import "server-only";
import { addEvent, type DB } from "./data";
import { pickStage, STAGE_ADJUST, STAGE_WAITING, zernioIds } from "./pieces";
import { reviewNote, STAGE_REVIEW, stageAfterReview, type ReviewPayload } from "./revisor";

type PieceRow = { id: string; stage: string; updated_at: string; zernio_post_ids: unknown };
type SpaceRow = { stages: string[]; review_min_score: number | string; review_criteria: string | null };

/** Grava o parecer do Hermes e aplica a etapa: nota ≥ mínimo → Aguardando aprovação; abaixo → Produção com os problemas no histórico. */
export async function applyReview(db: DB, piece: PieceRow, space: SpaceRow, r: ReviewPayload) {
  const minScore = Number(space.review_min_score ?? 7);
  const { data: row, error } = await db
    .from("piece_reviews")
    .insert({
      piece_id: piece.id,
      status: "ok",
      versao: r.versao ?? piece.updated_at,
      nota: r.nota,
      aprovado: r.aprovado,
      problemas: r.problemas as never,
      sugestoes: r.sugestoes as never,
      medidas: r.medidas as never,
      resumo: r.resumo,
      revisor: r.revisor,
      provider: "hermes",
      model: r.revisor,
      min_score: minScore,
      criteria: space.review_criteria,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  const next = stageAfterReview(piece.stage, r.nota, minScore, Object.keys(zernioIds(piece.zernio_post_ids)).length > 0);
  const note = reviewNote(r, minScore);
  const nota = String(r.nota).replace(".", ",");
  if (next === "aguardando")
    await db
      .from("pieces")
      .update({ stage: pickStage(space.stages, STAGE_WAITING) })
      .eq("id", piece.id);
  if (next === "producao")
    await db
      .from("pieces")
      .update({ stage: pickStage(space.stages, STAGE_ADJUST), adjustment_requested_at: new Date().toISOString(), adjustment_note: note, approved_at: null })
      .eq("id", piece.id);
  const where = next === "aguardando" ? " → Aguardando aprovação" : next === "producao" ? " → Produção" : "";
  await addEvent(db, piece.id, "reviewed", next === "producao" ? `${note}${where}` : `Revisor: nota ${nota}${where}`, { review_id: row.id, nota: r.nota, min_score: minScore }, r.revisor);
  return { review: row, stage: next === "aguardando" ? pickStage(space.stages, STAGE_WAITING) : next === "producao" ? pickStage(space.stages, STAGE_ADJUST) : piece.stage };
}

/** "Revisar de novo": devolve a peça para Revisão (o Hermes pega em /revisoes/pendentes). */
export async function sendBackToReview(db: DB, pieceId: string, stages: string[]) {
  await db
    .from("pieces")
    .update({ stage: pickStage(stages, STAGE_REVIEW) })
    .eq("id", pieceId);
  await addEvent(db, pieceId, "review_requested", "Devolvida para Revisão");
}
