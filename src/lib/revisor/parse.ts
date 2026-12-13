// Parser do parecer: aceita só o JSON no formato combinado; qualquer desvio vira ReviewError.

import { ReviewError, type Review } from "./types";

/** JSON Schema enviado ao provedor (e conferido aqui de novo). */
export const REVIEW_SCHEMA = {
  type: "object",
  properties: {
    nota: { type: "number", minimum: 0, maximum: 10, description: "Nota de 0 a 10 para a peça como está." },
    aprovado: { type: "boolean", description: "true só se a peça pode ir para aprovação sem mudanças." },
    problemas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          tipo: { type: "string", description: "Critério violado, curto (ex.: gancho, ritmo, legenda, fonte, cta, palavra proibida, tom)." },
          descricao: { type: "string", description: "O que está errado e onde (segundo ou slide)." },
        },
        required: ["tipo", "descricao"],
      },
    },
    sugestoes: { type: "array", items: { type: "string" }, description: "Mudanças concretas para corrigir." },
    resumo: { type: "string", description: "Uma frase com o veredito." },
  },
  required: ["nota", "aprovado", "problemas", "sugestoes", "resumo"],
} as const;

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Texto da resposta do modelo → parecer validado. Tolera cerca de código ```json. */
export function parseReview(text: string): Review {
  const clean = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  let raw: unknown;
  try {
    raw = JSON.parse(clean);
  } catch {
    throw new ReviewError(`O revisor não devolveu JSON: ${clean.slice(0, 120)}`);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ReviewError("Parecer não é um objeto JSON.");
  const r = raw as Record<string, unknown>;
  const nota = typeof r.nota === "number" ? r.nota : typeof r.nota === "string" ? Number(r.nota.replace(",", ".")) : NaN;
  if (!Number.isFinite(nota) || nota < 0 || nota > 10) throw new ReviewError(`Nota inválida: ${String(r.nota)}`);
  if (typeof r.aprovado !== "boolean") throw new ReviewError("Campo aprovado ausente ou não booleano.");
  if (!Array.isArray(r.problemas) || !Array.isArray(r.sugestoes)) throw new ReviewError("problemas e sugestoes precisam ser listas.");
  const problemas = r.problemas
    .map((p) =>
      p && typeof p === "object" ? { tipo: str((p as Record<string, unknown>).tipo) || "geral", descricao: str((p as Record<string, unknown>).descricao) } : { tipo: "geral", descricao: str(p) },
    )
    .filter((p) => p.descricao)
    .slice(0, 30);
  const sugestoes = r.sugestoes.map(str).filter(Boolean).slice(0, 30);
  return { nota: Math.round(nota * 10) / 10, aprovado: r.aprovado, problemas, sugestoes, resumo: str(r.resumo).slice(0, 500) };
}
