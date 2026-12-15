// Plano da peça (roteiro antes do render): o Hermes preenche, o Erick aprova ou pede mudança. Sem I/O.

import { isAllowedMediaUrl } from "./media";
import { STAGE_ADJUST, STAGE_SCRIPT } from "./pieces";

export type Cena = { n: number; texto_na_tela: string; imagem: string | null; observacao: string | null };
export type RegraOk = { regra: string; ok: boolean };
export type Plano = {
  gancho: string;
  legenda: string;
  roteiro: string;
  formato: string | null;
  duracao: string | null;
  storyboard: Cena[];
  referencias: string[];
  checklist: RegraOk[];
};

export const MAX_REFERENCIAS = 4;
export const MAX_CENAS = 60;
const MAX_REGRAS = 40;

type Result = { ok: true; value: Plano } | { ok: false; error: string };
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Valida o `plano` que o Hermes manda em POST /api/hermes/pieces. */
export function parsePlano(raw: unknown): Result {
  if (!obj(raw)) return { ok: false, error: "plano deve ser um objeto" };
  for (const k of ["storyboard", "referencias", "checklist"]) if (raw[k] !== undefined && raw[k] !== null && !Array.isArray(raw[k])) return { ok: false, error: `plano.${k} deve ser uma lista` };

  const cenas = (raw.storyboard as unknown[] | undefined) ?? [];
  if (cenas.length > MAX_CENAS) return { ok: false, error: `plano.storyboard aceita até ${MAX_CENAS} cenas` };
  const storyboard: Cena[] = [];
  for (const [i, c] of cenas.entries()) {
    if (!obj(c)) return { ok: false, error: `plano.storyboard[${i}] deve ser um objeto` };
    const imagem = text(c.imagem, 2000) || null;
    if (imagem && !isAllowedMediaUrl(imagem)) return { ok: false, error: `plano.storyboard[${i}].imagem deve ser https:// ou storage://` };
    const n = Number(c.n);
    storyboard.push({ n: Number.isFinite(n) && n > 0 ? Math.round(n) : i + 1, texto_na_tela: text(c.texto_na_tela, 500), imagem, observacao: text(c.observacao ?? c["observação"], 1000) || null });
  }

  const refs = ((raw.referencias as unknown[] | undefined) ?? []).map((r) => text(r, 2000)).filter(Boolean);
  if (refs.length > MAX_REFERENCIAS) return { ok: false, error: `plano.referencias aceita até ${MAX_REFERENCIAS} imagens` };
  if (refs.some((r) => !isAllowedMediaUrl(r))) return { ok: false, error: "plano.referencias deve ter URLs https:// ou storage://" };

  const regras = (raw.checklist as unknown[] | undefined) ?? [];
  if (regras.length > MAX_REGRAS) return { ok: false, error: `plano.checklist aceita até ${MAX_REGRAS} regras` };
  const checklist: RegraOk[] = [];
  for (const [i, r] of regras.entries()) {
    if (!obj(r) || !text(r.regra, 300)) return { ok: false, error: `plano.checklist[${i}] precisa de regra` };
    if (typeof r.ok !== "boolean") return { ok: false, error: `plano.checklist[${i}].ok deve ser true ou false` };
    checklist.push({ regra: text(r.regra, 300), ok: r.ok });
  }

  const value: Plano = {
    gancho: text(raw.gancho, 500),
    legenda: text(raw.legenda, 5000),
    roteiro: text(raw.roteiro ?? raw.narracao ?? raw["narração"], 20000),
    formato: text(raw.formato, 60) || null,
    duracao: typeof raw.duracao === "number" && Number.isFinite(raw.duracao) ? `${raw.duracao}s` : text(raw.duracao ?? raw["duração"], 40) || null,
    storyboard,
    referencias: refs,
    checklist,
  };
  if (!value.gancho && !value.roteiro && !storyboard.length) return { ok: false, error: "plano precisa de gancho, roteiro ou storyboard" };
  return { ok: true, value };
}

/** Lê o jsonb gravado (já validado na entrada); null se não há plano. */
export function readPlano(json: unknown): Plano | null {
  const r = parsePlano(json);
  return r.ok ? r.value : null;
}

export type PlanoStatus = "pendente" | "ajuste" | "aprovado";
export const PLANO_STATUS: PlanoStatus[] = ["pendente", "ajuste", "aprovado"];

type ForStatus = { stage: string; plano: unknown; adjustment_requested_at: string | null; adjustment_source: string | null; roteiro_aprovado_em: string | null };

/**
 * pendente = em Roteiro esperando o Erick; ajuste = o Erick pediu mudança no roteiro;
 * aprovado = roteiro aprovado e peça em Produção (pode renderizar). null = fora desse fluxo.
 */
export function planoStatus(p: ForStatus): PlanoStatus | null {
  if (!p.plano) return null;
  if (p.stage === STAGE_SCRIPT) return p.adjustment_requested_at && p.adjustment_source === "roteiro" ? "ajuste" : "pendente";
  if (p.stage === STAGE_ADJUST && p.roteiro_aprovado_em) return "aprovado";
  return null;
}

/**
 * Etapa ao salvar pelo Hermes uma peça com plano em Roteiro: se o espaço não exige aprovação,
 * vai direto para Produção já como roteiro aprovado. Sem plano, Roteiro continua sendo só uma etapa.
 */
export function scriptOnSave(stage: string | undefined, hasPlano: boolean, required: boolean): { stage: string | undefined; skipped: boolean } {
  if (stage === STAGE_SCRIPT && hasPlano && !required) return { stage: STAGE_ADJUST, skipped: true };
  return { stage, skipped: false };
}

/** "5 de 6 regras ok" para o resumo do card. */
export function checklistResumo(c: RegraOk[]): string | null {
  return c.length ? `${c.filter((r) => r.ok).length} de ${c.length} regras ok` : null;
}
