import "server-only";
import { addEvent, type DB } from "./data";
import { pickStage, STAGE_ADJUST, STAGE_WAITING, zernioIds } from "./pieces";
import { DEFAULT_MAX_ROUNDS, reviewNote, reviewOutcome, STAGE_REVIEW, type ReviewPayload } from "./revisor";

type PieceRow = { id: string; stage: string; updated_at: string; zernio_post_ids: unknown; review_round?: number | null };
type SpaceRow = { stages: string[]; review_min_score: number | string; review_criteria: string | null; review_max_rounds?: number | null };

/**
 * Grava o parecer do Hermes e aplica a etapa: nota ≥ mínimo → Aguardando aprovação; abaixo → Produção como ajuste do revisor
 * (rodada +1). Na última rodada reprovada a peça vai para Aguardando aprovação mesmo assim, com o parecer no histórico.
 */
export async function applyReview(db: DB, piece: PieceRow, space: SpaceRow, r: ReviewPayload) {
  const minScore = Number(space.review_min_score ?? 7);
  const maxRounds = space.review_max_rounds ?? DEFAULT_MAX_ROUNDS;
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

  const { next, round } = reviewOutcome({ stage: piece.stage, nota: r.nota, minScore, scheduled: Object.keys(zernioIds(piece.zernio_post_ids)).length > 0, round: piece.review_round ?? 0, maxRounds });
  const note = reviewNote(r, minScore);
  const nota = String(r.nota).replace(".", ",");
  const waiting = pickStage(space.stages, STAGE_WAITING);
  const adjust = pickStage(space.stages, STAGE_ADJUST);
  if (next === "aguardando")
    await db
      .from("pieces")
      .update({ stage: waiting })
      .eq("id", piece.id);
  if (next === "producao")
    await db
      .from("pieces")
      .update({ stage: adjust, adjustment_requested_at: new Date().toISOString(), adjustment_note: note, adjustment_source: "revisor", review_round: round, approved_at: null })
      .eq("id", piece.id);
  if (next === "esgotado")
    await db
      .from("pieces")
      .update({ stage: waiting, adjustment_requested_at: null, review_round: round, approved_at: null })
      .eq("id", piece.id);

  const where = next === "aguardando" ? " → Aguardando aprovação" : next === "producao" ? ` → Produção (rodada ${round} de ${maxRounds})` : "";
  await addEvent(db, piece.id, "reviewed", next === "producao" ? `${note}${where}` : `Revisor: nota ${nota}${where}`, { review_id: row.id, nota: r.nota, min_score: minScore, round }, r.revisor);
  if (next === "esgotado")
    await addEvent(db, piece.id, "review_exhausted", `Revisor não aprovou após ${round} rodada${round > 1 ? "s" : ""}: foi para aprovação mesmo assim.\n${note}`, { review_id: row.id, round, max_rounds: maxRounds }, r.revisor);
  return { review: row, stage: next === "aguardando" || next === "esgotado" ? waiting : next === "producao" ? adjust : piece.stage, round };
}

/** "Revisar de novo": devolve a peça para Revisão (o Hermes pega em /revisoes/pendentes). */
export async function sendBackToReview(db: DB, pieceId: string, stages: string[]) {
  await db
    .from("pieces")
    .update({ stage: pickStage(stages, STAGE_REVIEW) })
    .eq("id", pieceId);
  await addEvent(db, pieceId, "review_requested", "Devolvida para Revisão");
}
