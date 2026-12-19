// Pedidos: trabalho que o Erick pede e o Hermes produz. Regras sem I/O (painel e API do Hermes).

import { isStorageRef, storagePath } from "./media";
import { parseScheduled } from "./pieces";

export const TIPOS = [
  { value: "reel_noticia", label: "Reel notícia" },
  { value: "carrossel", label: "Carrossel" },
  { value: "post", label: "Post" },
  { value: "3d", label: "3D" },
  { value: "react", label: "React" },
  { value: "copy", label: "Copy" },
  { value: "outro", label: "Outro" },
] as const;
export type Tipo = (typeof TIPOS)[number]["value"];

// ordem da lista: o que espera o Erick primeiro
export const STATUSES = [
  { value: "aguardando_erick", label: "Aguardando Erick" },
  { value: "na_fila", label: "Na fila" },
  { value: "em_producao", label: "Em produção" },
  { value: "concluido", label: "Concluído" },
  { value: "cancelado", label: "Cancelado" },
] as const;
export type Status = (typeof STATUSES)[number]["value"];
export const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.value, s.label])) as Record<Status, string>;
export const TIPO_LABEL = Object.fromEntries(TIPOS.map((t) => [t.value, t.label])) as Record<Tipo, string>;

export const isStatus = (v: unknown): v is Status => STATUSES.some((s) => s.value === v);
const isTipo = (v: unknown): v is Tipo => TIPOS.some((t) => t.value === v);

export type RequestInput = {
  tipo: Tipo;
  titulo: string;
  briefing: string;
  links: string[];
  anexos: string[];
  horario_desejado: string | null;
  prioridade: "normal" | "urgente";
};

const list = (v: unknown) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/\r?\n/) : []).map((x) => String(x).trim()).filter(Boolean);

/** Valida o pedido vindo do formulário. Título vazio vira a primeira linha do briefing. */
export function normalizeRequestInput(raw: Record<string, unknown>, tz: string): { ok: true; value: RequestInput } | { ok: false; error: string } {
  if (!isTipo(raw.tipo)) return { ok: false, error: `Tipo deve ser ${TIPOS.map((t) => t.value).join(", ")}.` };
  const briefing = String(raw.briefing ?? "").trim();
  const titulo = (String(raw.titulo ?? "").trim() || briefing.split(/\r?\n/)[0].trim()).slice(0, 120);
  if (!titulo) return { ok: false, error: "Escreva o briefing (ou um título)." };
  const links = list(raw.links);
  const badLink = links.find((l) => !/^https?:\/\/\S+$/i.test(l));
  if (badLink) return { ok: false, error: `Link inválido: ${badLink.slice(0, 80)} (use http:// ou https://)` };
  const anexos = list(raw.anexos);
  const badAnexo = anexos.find((a) => !isStorageRef(a) || !storagePath(a) || storagePath(a).includes(".."));
  if (badAnexo) return { ok: false, error: `Anexo inválido: ${badAnexo.slice(0, 80)} (só arquivos do Storage)` };
  let horario: string | null;
  try {
    horario = parseScheduled(raw.horario_desejado || null, tz) ?? null;
  } catch {
    return { ok: false, error: "Horário desejado inválido." };
  }
  const urgente = raw.urgente === true || raw.urgente === "on" || raw.prioridade === "urgente";
  return { ok: true, value: { tipo: raw.tipo, titulo, briefing: briefing.slice(0, 20000), links: links.slice(0, 50), anexos: anexos.slice(0, 20), horario_desejado: horario, prioridade: urgente ? "urgente" : "normal" } };
}

/** "na_fila,em_producao" → lista válida; vazio = todos. */
export function parseStatusFilter(v: string | null): { ok: true; value: Status[] } | { ok: false; error: string } {
  if (!v) return { ok: true, value: [] };
  const parts = v.split(",").map((s) => s.trim()).filter(Boolean);
  const bad = parts.find((s) => !isStatus(s));
  return bad ? { ok: false, error: `status inválido: ${bad}. Use ${STATUSES.map((s) => s.value).join(", ")}` } : { ok: true, value: parts as Status[] };
}

/** Resposta do Erick num pedido que esperava por ele devolve a vez ao Hermes. */
export function statusAfterErickReply(status: string): Status | null {
  return status === "aguardando_erick" ? "em_producao" : null;
}

export function addPieceId(ids: string[] | null | undefined, id: string) {
  return (ids ?? []).includes(id) ? (ids ?? []) : [...(ids ?? []), id];
}
