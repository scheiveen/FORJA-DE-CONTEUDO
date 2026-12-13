// Depois do parecer: segue para aprovação ou volta para produção com os motivos.

import type { Review } from "./types";

export const STAGE_REVIEW = "Revisão";

export type Decision = { pass: boolean; note: string | null };

/** Passa só se o modelo aprovou E a nota alcançou o mínimo do espaço. */
export function decide(review: Review, minScore: number): Decision {
  const pass = review.aprovado && review.nota >= minScore;
  if (pass) return { pass, note: null };
  const nota = String(review.nota).replace(".", ",");
  const lines = [
    `Revisor (nota ${nota}/10, mínimo ${String(minScore).replace(".", ",")})${review.resumo ? `: ${review.resumo}` : ""}`,
    ...review.problemas.map((p) => `- [${p.tipo}] ${p.descricao}`),
    ...(review.sugestoes.length ? ["Sugestões:", ...review.sugestoes.map((s) => `- ${s}`)] : []),
  ];
  return { pass, note: lines.join("\n").slice(0, 4000) };
}

/** Critérios do espaço; sem texto, usa os padrão. */
export const DEFAULT_CRITERIA = `- Gancho nos 2 primeiros segundos.
- Ritmo: nada parado mais de 1,5 s.
- Legenda legível e sóbria, sem visual cartoon.
- Nenhum quadro só com fundo.
- Fatos e números com fonte.
- CTA de interação (pergunta), nunca de venda nem "link da bio".
- Palavras proibidas: aprov, seu ok, espera o, Black, série.
- Nada de IA falhando como tema.
- Português natural, sem cara de IA.`;

/**
 * Para onde a peça vai depois do parecer. Só mexe em peça antes da aprovação
 * (Revisão ou Aguardando aprovação) e sem post no Zernio; o resto só registra o parecer.
 */
export function stageAfterReview(current: string, pass: boolean, scheduled: boolean): "aguardando" | "producao" | null {
  if (scheduled || (current !== STAGE_REVIEW && current !== "Aguardando aprovação")) return null;
  return pass ? "aguardando" : "producao";
}
