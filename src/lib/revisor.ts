// Revisor: o Hermes revisa a peça fora do app e manda o parecer; aqui só valida e decide a etapa.

export const STAGE_REVIEW = "Revisão";

export type Problem = { tipo: string; segundo?: number; descricao: string };
export type Medidas = { lufs?: number; duracao?: number; cortes_por_seg?: number; quadros_vazios?: number; silencio_max?: number; nota_copy?: number; nota_execucao?: number; palavras_proibidas?: string[] };
export type ReviewPayload = { nota: number; aprovado: boolean; problemas: Problem[]; sugestoes: string[]; medidas: Medidas; revisor: string; versao: string | null; resumo: string | null };

export const DEFAULT_CRITERIA = `- Gancho nos 2 primeiros segundos.
- Nada parado mais de 1,5 s.
- Legenda sóbria, sem visual cartoon.
- Nenhum quadro só com fundo.
- Fatos com fonte.
- CTA de pergunta, nunca de venda nem "link da bio".
- Palavras proibidas: aprov, seu ok, espera o, Black, série.
- Nada de IA falhando como tema.
- Português natural.`;

const NUM_MEDIDAS = ["lufs", "duracao", "cortes_por_seg", "quadros_vazios", "silencio_max", "nota_copy", "nota_execucao"] as const;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : undefined;

/** Corpo do POST /api/hermes/pieces/:id/review → parecer validado. */
export function parseReviewPayload(raw: Record<string, unknown>, minScore: number): { ok: true; value: ReviewPayload } | { ok: false; error: string } {
  const nota = num(raw.nota);
  if (nota === undefined || nota < 0 || nota > 10) return { ok: false, error: "nota deve ser um número de 0 a 10" };
  if (raw.aprovado !== undefined && typeof raw.aprovado !== "boolean") return { ok: false, error: "aprovado deve ser true ou false" };
  const problemasRaw = raw.problemas ?? [];
  if (!Array.isArray(problemasRaw)) return { ok: false, error: "problemas deve ser uma lista" };
  const problemas: Problem[] = [];
  for (const [i, p] of problemasRaw.entries()) {
    if (!p || typeof p !== "object") return { ok: false, error: `problemas[${i}] deve ser {tipo, segundo?, descricao}` };
    const o = p as Record<string, unknown>;
    const descricao = str(o.descricao);
    if (!descricao) return { ok: false, error: `problemas[${i}].descricao é obrigatória` };
    const segundo = o.segundo === undefined || o.segundo === null ? undefined : num(o.segundo);
    if (segundo !== undefined && segundo < 0) return { ok: false, error: `problemas[${i}].segundo inválido` };
    if (o.segundo !== undefined && o.segundo !== null && segundo === undefined) return { ok: false, error: `problemas[${i}].segundo deve ser número` };
    problemas.push({ tipo: str(o.tipo) || "geral", ...(segundo !== undefined ? { segundo } : {}), descricao: descricao.slice(0, 1000) });
  }
  const sugRaw = raw.sugestoes ?? [];
  if (!Array.isArray(sugRaw) || sugRaw.some((s) => typeof s !== "string")) return { ok: false, error: "sugestoes deve ser uma lista de textos" };
  const medRaw = raw.medidas ?? {};
  if (typeof medRaw !== "object" || Array.isArray(medRaw) || medRaw === null) return { ok: false, error: "medidas deve ser um objeto" };
  const m = medRaw as Record<string, unknown>;
  const medidas: Medidas = {};
  for (const k of NUM_MEDIDAS) {
    if (m[k] === undefined || m[k] === null) continue;
    const v = num(m[k]);
    if (v === undefined) return { ok: false, error: `medidas.${k} deve ser número` };
    medidas[k] = v;
  }
  if (m.palavras_proibidas !== undefined && m.palavras_proibidas !== null) {
    if (!Array.isArray(m.palavras_proibidas) || m.palavras_proibidas.some((w) => typeof w !== "string")) return { ok: false, error: "medidas.palavras_proibidas deve ser uma lista de textos" };
    medidas.palavras_proibidas = m.palavras_proibidas as string[];
  }
  return {
    ok: true,
    value: {
      nota: Math.round(nota * 10) / 10,
      aprovado: typeof raw.aprovado === "boolean" ? raw.aprovado : nota >= minScore,
      problemas: problemas.slice(0, 50),
      sugestoes: (sugRaw as string[])
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 50),
      medidas,
      revisor: str(raw.revisor) || "hermes-revisor",
      versao: str(raw.versao) || null,
      resumo: str(raw.resumo) || null,
    },
  };
}

/** Para onde a peça vai depois do parecer (null = fica onde está). Peça já no Zernio não se move. */
export function stageAfterReview(current: string, nota: number, minScore: number, scheduled: boolean): "aguardando" | "producao" | null {
  if (scheduled || (current !== STAGE_REVIEW && current !== "Aguardando aprovação")) return null;
  return nota >= minScore ? "aguardando" : "producao";
}

export const DEFAULT_MAX_ROUNDS = 3;

/**
 * Resultado do parecer com as rodadas: reprovado conta uma rodada; na última, em vez de voltar para Produção,
 * a peça vai para o Erick ("esgotado"). round = valor novo de pieces.review_round.
 */
export function reviewOutcome(o: { stage: string; nota: number; minScore: number; scheduled: boolean; round: number; maxRounds: number }): { next: "aguardando" | "producao" | "esgotado" | null; round: number } {
  const next = stageAfterReview(o.stage, o.nota, o.minScore, o.scheduled);
  if (next !== "producao") return { next, round: o.round };
  const round = o.round + 1;
  return { next: round >= Math.max(1, o.maxRounds) ? "esgotado" : "producao", round };
}

/** Etapa ao salvar pelo Hermes: com o revisor desligado no espaço, Revisão pula direto para aprovação. */
export function stageOnSave(stage: string | undefined, reviewEnabled: boolean): { stage: string | undefined; skipped: boolean } {
  if (stage === STAGE_REVIEW && !reviewEnabled) return { stage: "Aguardando aprovação", skipped: true };
  return { stage, skipped: false };
}

/**
 * Selo do card: verde se o revisor aprovou; vermelho se reprovou e a peça está na frente do Erick (rodadas esgotadas
 * ou aprovada assim mesmo), com o resumo do parecer; neutro enquanto o Hermes corrige.
 */
export function reviewSeal(review: { nota: number | null; aprovado: boolean | null; resumo: string | null } | null, correcting: boolean) {
  if (!review || review.nota === null) return null;
  const nota = String(review.nota).replace(".", ",");
  if (review.aprovado) return { tone: "green" as const, nota, failed: null };
  if (correcting) return { tone: "stone" as const, nota, failed: null };
  return { tone: "red" as const, nota, failed: review.resumo?.trim() || "sem resumo" };
}

export const fmtSec =(s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Texto do parecer para o histórico e para o ajuste pedido. */
export function reviewNote(r: Pick<ReviewPayload, "nota" | "problemas" | "sugestoes" | "resumo">, minScore: number) {
  const n = (v: number) => String(v).replace(".", ",");
  return [
    `Revisor (nota ${n(r.nota)}/10, mínimo ${n(minScore)})${r.resumo ? `: ${r.resumo}` : ""}`,
    ...r.problemas.map((p) => `- [${p.tipo}]${p.segundo !== undefined ? ` ${fmtSec(p.segundo)}` : ""} ${p.descricao}`),
    ...(r.sugestoes.length ? ["Sugestões:", ...r.sugestoes.map((s) => `- ${s}`)] : []),
  ]
    .join("\n")
    .slice(0, 4000);
}
