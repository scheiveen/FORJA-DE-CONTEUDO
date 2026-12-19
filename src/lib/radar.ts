// Radar: relatórios do Hermes (perfil e concorrentes) e as ideias que saem deles. Regras sem I/O (painel e API do Hermes).

import type { Tipo } from "./requests";

export const RADAR_TIPOS = [
  { value: "perfil", label: "Perfil" },
  { value: "concorrentes", label: "Concorrentes" },
] as const;
export type RadarTipo = (typeof RADAR_TIPOS)[number]["value"];
export const RADAR_TIPO_LABEL = Object.fromEntries(RADAR_TIPOS.map((t) => [t.value, t.label])) as Record<RadarTipo, string>;
export const isRadarTipo = (v: unknown): v is RadarTipo => RADAR_TIPOS.some((t) => t.value === v);

export const IDEIA_STATUSES = ["nova", "virou_pedido", "descartada"] as const;
export type IdeiaStatus = (typeof IDEIA_STATUSES)[number];
export const isIdeiaStatus = (v: unknown): v is IdeiaStatus => IDEIA_STATUSES.includes(v as IdeiaStatus);

export type Destaque = { perfil: string; formato: string; tema: string; curtidas: number | null; comentarios: number | null; views: number | null; url: string | null };
export type IdeiaInput = { titulo: string; formato: string; origem_url: string | null; cena: string; falta_definir: string; ponto_fraco: string; recomendada: boolean };
export type RadarInput = {
  workspace: string | null;
  tipo: RadarTipo;
  periodo_inicio: string;
  periodo_fim: string;
  titulo: string;
  resumo_md: string;
  destaques: Destaque[];
  ideias: IdeiaInput[];
};

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Valida o corpo de POST /api/hermes/radar. */
export function parseRadarInput(body: Record<string, unknown>): Result<RadarInput> {
  if (!isRadarTipo(body.tipo)) return { ok: false, error: "tipo deve ser perfil ou concorrentes" };
  if (!isDate(body.periodo_inicio) || !isDate(body.periodo_fim)) return { ok: false, error: "periodo_inicio e periodo_fim devem ser datas AAAA-MM-DD" };
  if (body.periodo_fim < body.periodo_inicio) return { ok: false, error: "periodo_fim antes de periodo_inicio" };
  const titulo = str(body.titulo, 200);
  if (!titulo) return { ok: false, error: "titulo obrigatório" };
  if (body.workspace != null && typeof body.workspace !== "string") return { ok: false, error: "workspace deve ser o slug do espaço" };
  if (body.destaques != null && !Array.isArray(body.destaques)) return { ok: false, error: "destaques deve ser uma lista" };
  if (body.ideias != null && !Array.isArray(body.ideias)) return { ok: false, error: "ideias deve ser uma lista" };
  const rawD = (body.destaques ?? []) as unknown[];
  const rawI = (body.ideias ?? []) as unknown[];
  if (rawD.length > 100 || rawI.length > 50) return { ok: false, error: "no máximo 100 destaques e 50 ideias" };

  const destaques: Destaque[] = [];
  for (const [i, raw] of rawD.entries()) {
    const d = obj(raw);
    if (!d) return { ok: false, error: `destaques[${i}] deve ser um objeto` };
    const url = str(d.url, 2000) || null;
    if (url && !isUrl(url)) return { ok: false, error: `destaques[${i}].url inválida (use http:// ou https://)` };
    destaques.push({ perfil: str(d.perfil, 120), formato: str(d.formato, 60), tema: str(d.tema, 300), curtidas: num(d.curtidas), comentarios: num(d.comentarios), views: num(d.views), url });
  }

  const ideias: IdeiaInput[] = [];
  for (const [i, raw] of rawI.entries()) {
    const d = obj(raw);
    if (!d) return { ok: false, error: `ideias[${i}] deve ser um objeto` };
    const t = str(d.titulo, 200);
    if (!t) return { ok: false, error: `ideias[${i}].titulo obrigatório` };
    const origem = str(d.origem_url, 2000) || null;
    if (origem && !isUrl(origem)) return { ok: false, error: `ideias[${i}].origem_url inválida (use http:// ou https://)` };
    ideias.push({ titulo: t, formato: str(d.formato, 60), origem_url: origem, cena: str(d.cena, 5000), falta_definir: str(d.falta_definir, 5000), ponto_fraco: str(d.ponto_fraco, 5000), recomendada: d.recomendada === true });
  }

  return { ok: true, value: { workspace: str(body.workspace, 80) || null, tipo: body.tipo, periodo_inicio: body.periodo_inicio, periodo_fim: body.periodo_fim, titulo, resumo_md: str(body.resumo_md, 50000), destaques, ideias } };
}

/** ?status=descartada&dias=30 → filtros válidos (dias de 1 a 365, padrão 30; sem status = todas). */
export function parseIdeiasQuery(params: URLSearchParams): Result<{ status: IdeiaStatus[]; dias: number }> {
  const status = (params.get("status") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const badStatus = status.find((s) => !isIdeiaStatus(s));
  if (badStatus) return { ok: false, error: `status inválido: ${badStatus}. Use ${IDEIA_STATUSES.join(", ")}` };
  const rawDias = params.get("dias");
  const dias = rawDias == null || rawDias === "" ? 30 : Number(rawDias);
  if (!Number.isInteger(dias) || dias < 1 || dias > 365) return { ok: false, error: "dias deve ser um inteiro de 1 a 365" };
  return { ok: true, value: { status: status as IdeiaStatus[], dias } };
}

/** Formato livre da ideia ("Reel", "carrossel 5 slides"…) → tipo do pedido. */
export function tipoFromFormato(formato: string): Tipo {
  const f = formato.toLowerCase();
  if (f.includes("carrossel") || f.includes("carousel")) return "carrossel";
  if (/\bpost\b|imagem [úu]nica|foto/.test(f)) return "post";
  if (f.includes("3d")) return "3d";
  if (f.includes("react")) return "react";
  if (f.includes("copy") || f.includes("legenda") || f.includes("texto")) return "copy";
  if (/reel|v[íi]deo|short|story/.test(f)) return "reel_noticia";
  return "outro";
}

/** Briefing do pedido criado a partir de uma ideia: título + cena + o que falta definir + link de origem. */
export function briefingFromIdeia(i: Pick<IdeiaInput, "titulo" | "cena" | "falta_definir" | "origem_url">): string {
  return [i.titulo, i.cena && `Cena:\n${i.cena}`, i.falta_definir && `Falta definir:\n${i.falta_definir}`, i.origem_url && `Origem: ${i.origem_url}`].filter(Boolean).join("\n\n");
}

const fmt = (n: number | null) => (n == null ? null : n.toLocaleString("pt-BR"));

/** Linha de um destaque: "@perfil · Reel · tema (1.234 views, 56 curtidas, 7 comentários)". */
export function destaqueLinha(d: Destaque): string {
  const nums = [fmt(d.views) && `${fmt(d.views)} views`, fmt(d.curtidas) && `${fmt(d.curtidas)} curtidas`, fmt(d.comentarios) && `${fmt(d.comentarios)} comentários`].filter(Boolean);
  const head = [d.perfil, d.formato, d.tema].filter(Boolean).join(" · ") || "Post";
  return nums.length ? `${head} (${nums.join(", ")})` : head;
}

/** Pedido a partir de um destaque do Radar: refazer/adaptar o post que se destacou. */
export function pedidoFromDestaque(d: Destaque, relatorio: string) {
  const titulo = (d.tema || `Post de ${d.perfil || "referência"}`).slice(0, 120);
  const briefing = [`Fazer a nossa versão deste post que se destacou no Radar (“${relatorio}”):`, destaqueLinha(d), d.url && `Post: ${d.url}`].filter(Boolean).join("\n\n");
  return { tipo: tipoFromFormato(d.formato), titulo, briefing, links: d.url ?? "" };
}

/** Pedido a partir do relatório inteiro: o resumo e os destaques viram o briefing. */
export function pedidoFromRelatorio(r: { titulo: string; resumo_md: string; destaques: Destaque[] }) {
  const destaques = r.destaques.length ? `Destaques:\n${r.destaques.map((d) => `- ${destaqueLinha(d)}${d.url ? ` ${d.url}` : ""}`).join("\n")}` : "";
  const briefing = [`A partir do Radar “${r.titulo}”.`, r.resumo_md.trim(), destaques].filter(Boolean).join("\n\n").slice(0, 20000);
  const links = [...new Set(r.destaques.map((d) => d.url).filter((u): u is string => !!u))].slice(0, 50).join("\n");
  return { tipo: "outro" as Tipo, titulo: r.titulo.slice(0, 120), briefing, links };
}
