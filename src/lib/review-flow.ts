import "server-only";
import { addEvent, makeSigner, type DB } from "./data";
import { inferMediaType, isStorageRef, parseMedia, storagePath } from "./media";
import { pickStage, STAGE_ADJUST, STAGE_WAITING, zernioIds } from "./pieces";
import { decide, DEFAULT_CRITERIA, STAGE_REVIEW, stageAfterReview } from "./revisor/decide";
import { ReviewError, type ProviderFile, type ReviewMedia, type Reviewer } from "./revisor/types";

export type ReviewRun = { status: "desligado" | "ignorado" | "aprovado" | "reprovado" | "erro"; message: string; reviewId?: string };

const READ_TTL = 15 * 60;
const BUDGET_MS = 50_000; // cabe nos 60 s da Vercel Hobby com folga para gravar

/**
 * Roda o revisor numa peça e aplica a etapa. Sem `force`, só age em peça na etapa Revisão.
 * Sem revisor configurado: a peça em Revisão segue direto para aprovação.
 */
export async function runReview(db: DB, pieceId: string, reviewer: Reviewer | null, opts: { force?: boolean; actor?: string; budgetMs?: number } = {}): Promise<ReviewRun> {
  const actor = opts.actor ?? "revisor";
  const { data: piece } = await db.from("pieces").select("*, space:spaces(*)").eq("id", pieceId).maybeSingle();
  if (!piece) return { status: "erro", message: "Peça não encontrada." };
  const space = piece.space as unknown as { stages: string[]; review_criteria: string | null; review_min_score: number };
  const inReview = piece.stage === STAGE_REVIEW;
  if (!opts.force && !inReview) return { status: "ignorado", message: `Peça está em ${piece.stage}, não em ${STAGE_REVIEW}.` };
  const scheduled = Object.keys(zernioIds(piece.zernio_post_ids)).length > 0;

  if (!reviewer) {
    if (inReview) {
      await db
        .from("pieces")
        .update({ stage: pickStage(space.stages, STAGE_WAITING) })
        .eq("id", pieceId);
      await addEvent(db, pieceId, "review_skipped", "Revisor desligado: seguiu para aprovação", {}, actor);
    }
    return { status: "desligado", message: "Revisor desligado (GEMINI_API_KEY não configurada)." };
  }

  const started = Date.now();
  const minScore = Number(space.review_min_score ?? 7);
  const criteria = space.review_criteria?.trim() || DEFAULT_CRITERIA;
  const refs = [
    ...parseMedia(piece.media).map((m) => ({ key: m.url, type: m.type ?? inferMediaType(m.url), role: "midia" as const })),
    ...(piece.cover_url && piece.format !== "carrossel" ? [{ key: piece.cover_url, type: "image" as const, role: "capa" as const }] : []),
  ];
  const sign = await makeSigner(
    db,
    refs.map((r) => r.key),
    READ_TTL,
  );
  const media: ReviewMedia[] = [];
  for (const r of refs) {
    const url = isStorageRef(r.key) ? await sign(storagePath(r.key)) : r.key;
    if (url) media.push({ ...r, url });
  }
  const { data: last } = await db.from("piece_reviews").select("provider_files").eq("piece_id", pieceId).order("created_at", { ascending: false }).limit(1).maybeSingle();

  const base = { piece_id: pieceId, provider: reviewer.provider, model: reviewer.model, min_score: minScore, criteria };
  try {
    if (!media.length) throw new ReviewError("A peça não tem mídia para revisar.");
    const out = await reviewer.reviewPiece(
      { title: piece.title, format: piece.format, mode: piece.mode, caption: piece.caption, youtubeTitle: piece.youtube_title, criteria, minScore, media },
      { deadline: started + (opts.budgetMs ?? BUDGET_MS), files: (last?.provider_files ?? {}) as Record<string, ProviderFile> },
    );
    const d = decide(out.review, minScore);
    const { data: row } = await db
      .from("piece_reviews")
      .insert({
        ...base,
        status: "ok",
        ...out.review,
        problemas: out.review.problemas as never,
        sugestoes: out.review.sugestoes as never,
        usage: out.usage as never,
        provider_files: out.files as never,
        duration_ms: Date.now() - started,
      })
      .select("id")
      .single();
    const next = stageAfterReview(piece.stage, d.pass, scheduled);
    if (next === "aguardando")
      await db
        .from("pieces")
        .update({ stage: pickStage(space.stages, STAGE_WAITING) })
        .eq("id", pieceId);
    if (next === "producao")
      await db
        .from("pieces")
        .update({ stage: pickStage(space.stages, STAGE_ADJUST), adjustment_requested_at: new Date().toISOString(), adjustment_note: d.note, approved_at: null })
        .eq("id", pieceId);
    const verdict = d.pass ? "aprovada" : "reprovada";
    await addEvent(
      db,
      pieceId,
      "reviewed",
      `Revisor: nota ${String(out.review.nota).replace(".", ",")} · ${verdict}${next ? (next === "aguardando" ? " → Aguardando aprovação" : " → Produção") : ""}`,
      { review_id: row?.id ?? null },
      actor,
    );
    return { status: d.pass ? "aprovado" : "reprovado", message: `Nota ${String(out.review.nota).replace(".", ",")}/10 · ${verdict}.`, reviewId: row?.id };
  } catch (e) {
    const err = e instanceof ReviewError ? e : new ReviewError((e as Error).message);
    const { data: row } = await db
      .from("piece_reviews")
      .insert({ ...base, status: "erro", erro: err.message.slice(0, 1000), provider_files: err.files as never, duration_ms: Date.now() - started })
      .select("id")
      .single();
    await addEvent(db, pieceId, "review_error", `Revisor falhou: ${err.message}`, { review_id: row?.id ?? null }, actor);
    return { status: "erro", message: `Revisor falhou: ${err.message}. Use Revisar de novo (o vídeo já enviado é reaproveitado).`, reviewId: row?.id };
  }
}
