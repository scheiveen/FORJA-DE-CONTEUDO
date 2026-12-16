// Regras de peça compartilhadas pelo painel e pela API do Hermes (sem I/O, testável).

import { isAllowedMediaUrl, parseMedia, type MediaItem } from "./media";
import { localNaiveToUtc } from "./time";
import { FORMATS, PLATFORMS, type Format, type Platform } from "./zernio";

export const DEFAULT_STAGES = ["Pauta", "Roteiro", "Revisão", "Produção", "Aguardando aprovação", "Aprovado", "Agendado", "Publicado"];
export const STAGE_ADJUST = "Produção";
/** Filtro PostgREST: ajuste pedido pelo Erick, na peça pronta ou no roteiro (ou antigo, sem origem). */
export const ERICK_ADJUST = "adjustment_source.is.null,adjustment_source.in.(erick,roteiro)";
/** Etapa em que o Erick aprova o plano antes do render. */
/** Formatos para filtros da interface. */
export const FORMATS_UI = [
  { value: "reel", label: "Reel" },
  { value: "carrossel", label: "Carrossel" },
  { value: "post", label: "Post" },
  { value: "short", label: "Short" },
  { value: "story", label: "Story" },
];
export const STAGE_SCRIPT = "Roteiro";
export const STAGE_WAITING = "Aguardando aprovação";
/** Aprovada pelo Erick, ainda sem post no Zernio (falta escolher o horário e Agendar). */
export const STAGE_APPROVED = "Aprovado";
export const STAGE_SCHEDULED = "Agendado";
export const STAGE_PUBLISHED = "Publicado";

export const MATERIALS = ["3d", "react"] as const;
export type Material = (typeof MATERIALS)[number];

export const FORMAT_LABEL: Record<Format, string> = { reel: "Reel", carrossel: "Carrossel", short: "Short", story: "Story", post: "Post" };
export const PLATFORM_LABEL: Record<Platform, string> = { instagram: "Instagram", youtube: "YouTube" };

/** Etapa existente no espaço, ou a mais próxima disponível. */
export function pickStage(stages: string[], wanted: string) {
  return stages.includes(wanted) ? wanted : (stages[0] ?? wanted);
}

export type PieceInput = {
  external_id?: string | null;
  title?: string;
  format?: Format;
  platforms?: Platform[];
  mode?: "feed" | "trial";
  scheduled_at?: string | null;
  caption?: string;
  youtube_title?: string | null;
  cover_url?: string | null;
  media?: MediaItem[];
  stage?: string;
  notes?: string | null;
  material?: Material | null;
};

type Result = { ok: true; value: PieceInput } | { ok: false; error: string };

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? undefined : String(v));
const optStr = (v: unknown) => {
  if (v === null) return null;
  const s = str(v)?.trim();
  return s === undefined ? undefined : s || null;
};

/** Converte data com fuso (ISO) ou hora local "YYYY-MM-DDTHH:mm" (no fuso do espaço) em ISO UTC. */
export function parseScheduled(v: unknown, tz: string): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const s = String(v).trim();
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) throw new Error("scheduled_at inválido");
    return d.toISOString();
  }
  return localNaiveToUtc(s, tz).toISOString();
}

export type ScheduleInput = { ok: true; when: string; agora: boolean } | { ok: false; error: string };

/**
 * Pedido de agendamento (botão Agendar e POST /api/hermes/pieces/:id/agendar): `{scheduled_at}` ou `{agora: true}`.
 * Sem nenhum dos dois vale o horário que a peça já tem (`current`).
 */
export function parseScheduleInput(raw: { scheduled_at?: unknown; agora?: unknown }, tz: string, current: string | null, now = new Date()): ScheduleInput {
  const agora = raw.agora === true;
  if (raw.agora !== undefined && raw.agora !== null && typeof raw.agora !== "boolean") return { ok: false, error: "agora deve ser true ou false" };
  let given: string | null | undefined;
  try {
    given = parseScheduled(raw.scheduled_at, tz);
  } catch {
    return { ok: false, error: "scheduled_at inválido (use YYYY-MM-DDTHH:mm no fuso do espaço ou ISO com fuso)" };
  }
  if (agora) return given ? { ok: false, error: "Mande scheduled_at ou agora: true, não os dois" } : { ok: true, when: now.toISOString(), agora: true };
  const when = given ?? current;
  if (!when) return { ok: false, error: "Informe scheduled_at ou agora: true" };
  if (Date.parse(when) < now.getTime() - 60_000) return { ok: false, error: "Esse horário já passou. Escolha outro ou use Postar agora." };
  return { ok: true, when, agora: false };
}

/**
 * Valida o corpo vindo do formulário ou da API.
 * `partial` = atualização (campos ausentes ficam como estão).
 */
export function normalizePieceInput(raw: Record<string, unknown>, opts: { partial: boolean; timezone: string; stages: string[] }): Result {
  const out: PieceInput = {};
  try {
    if (raw.external_id !== undefined) out.external_id = optStr(raw.external_id);
    if (raw.title !== undefined || !opts.partial) {
      const t = str(raw.title)?.trim();
      if (!t) return { ok: false, error: "title é obrigatório" };
      out.title = t.slice(0, 200);
    }
    if (raw.format !== undefined) {
      if (!FORMATS.includes(raw.format as Format)) return { ok: false, error: `format deve ser ${FORMATS.join(", ")}` };
      out.format = raw.format as Format;
    }
    if (raw.platforms !== undefined) {
      const list = (Array.isArray(raw.platforms) ? raw.platforms : String(raw.platforms).split(",")).map((p) => String(p).trim()).filter(Boolean);
      if (!list.length || list.some((p) => !PLATFORMS.includes(p as Platform))) return { ok: false, error: "platforms deve conter instagram e/ou youtube" };
      out.platforms = [...new Set(list)] as Platform[];
    }
    if (raw.mode !== undefined) {
      if (raw.mode !== "feed" && raw.mode !== "trial") return { ok: false, error: "mode deve ser feed ou trial" };
      out.mode = raw.mode;
    }
    const sched = parseScheduled(raw.scheduled_at, opts.timezone);
    if (sched !== undefined) out.scheduled_at = sched;
    if (raw.caption !== undefined) out.caption = str(raw.caption) ?? "";
    if (raw.youtube_title !== undefined) out.youtube_title = optStr(raw.youtube_title);
    if (raw.cover_url !== undefined) {
      const c = optStr(raw.cover_url);
      if (c && !isAllowedMediaUrl(c)) return { ok: false, error: "cover_url deve ser https:// ou storage://" };
      out.cover_url = c;
    }
    if (raw.media !== undefined) {
      const media = parseMedia(raw.media);
      const bad = media.find((m) => !isAllowedMediaUrl(m.url));
      if (bad) return { ok: false, error: `mídia inválida: ${bad.url.slice(0, 80)} (use https:// ou storage://)` };
      out.media = media;
    }
    if (raw.stage !== undefined) {
      const s = str(raw.stage)?.trim() ?? "";
      if (!opts.stages.includes(s)) return { ok: false, error: `stage deve ser uma de: ${opts.stages.join(", ")}` };
      out.stage = s;
    }
    if (raw.notes !== undefined) out.notes = optStr(raw.notes);
    // só na criação: o código (RE01, 3D01…) sai do material/formato e não muda depois
    if (!opts.partial && raw.material !== undefined && raw.material !== null && raw.material !== "") {
      if (!MATERIALS.includes(raw.material as Material)) return { ok: false, error: `material deve ser ${MATERIALS.join(" ou ")} (ou vazio)` };
      out.material = raw.material as Material;
    }
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  return { ok: true, value: out };
}

/** Texto do campo "uma mídia por linha" → lista. */
export function mediaFromLines(text: string): MediaItem[] {
  return parseMedia(text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
}

export function slugify(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function stagesFromText(text: string) {
  const list = [...new Set(text.split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean))];
  return list.length ? list : DEFAULT_STAGES;
}

export function zernioIds(v: unknown): Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, id]) => typeof id === "string")) as Record<string, string>;
}
