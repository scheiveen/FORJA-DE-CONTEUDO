// Chat com o Hermes: regras sem I/O (painel e API do Hermes).

import { isStorageRef } from "./media";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export type ChatInput = { texto: string; piece_id: string | null; request_id: string | null; anexos: string[] };

/** Valida a mensagem (do painel ou do Hermes). piece_id/request_id vazios viram null. */
export function parseChatInput(raw: Record<string, unknown>): { ok: true; value: ChatInput } | { ok: false; error: string } {
  const texto = typeof raw.texto === "string" ? raw.texto.trim() : "";
  if (!texto) return { ok: false, error: "texto é obrigatório" };
  const ref = (k: "piece_id" | "request_id") => (raw[k] == null || raw[k] === "" ? null : raw[k]);
  const piece_id = ref("piece_id");
  const request_id = ref("request_id");
  if (piece_id !== null && !isId(piece_id)) return { ok: false, error: "piece_id inválido" };
  if (request_id !== null && !isId(request_id)) return { ok: false, error: "request_id inválido" };
  const anexos = raw.anexos == null ? [] : raw.anexos;
  if (!Array.isArray(anexos) || anexos.some((a) => typeof a !== "string" || !isStorageRef(a))) return { ok: false, error: "anexos devem ser storage://" };
  return { ok: true, value: { texto: texto.slice(0, 20000), piece_id, request_id, anexos: anexos as string[] } };
}

/** {ids:[...]} → lista de uuids, ou erro. */
export function parseIds(raw: Record<string, unknown> | null): { ok: true; value: string[] } | { ok: false; error: string } {
  const ids = raw?.ids;
  if (!Array.isArray(ids) || !ids.length) return { ok: false, error: "ids é obrigatório (lista)" };
  if (ids.length > 500) return { ok: false, error: "no máximo 500 ids" };
  if (!ids.every(isId)) return { ok: false, error: "ids inválidos" };
  return { ok: true, value: [...new Set(ids)] };
}

/** A última mensagem é do Erick e o Hermes ainda não leu: mostra "vai responder". */
export function esperandoHermes(msgs: { autor: string; lida_pelo_hermes: boolean }[]) {
  const last = msgs.at(-1);
  return !!last && last.autor === "erick" && !last.lida_pelo_hermes;
}
