// Saúde da publicação: contas do Zernio, posts que falharam e posts atrasados.
// Docs: https://docs.zernio.com/accounts/get-all-accounts-health e https://docs.zernio.com/posts/list-posts

import { STAGE_ADJUST } from "./pieces";
import { STAGE_REVIEW } from "./revisor";
import { hourLabel } from "./time";
import { ZERNIO_API } from "./zernio";

export type AlertTipo = "conta_desconectada" | "post_falhou" | "post_atrasado" | "revisao_atrasada" | "integracao_erro";
export type AlertCandidate = { workspace_id: string; tipo: AlertTipo; referencia: string; piece_id: string | null; mensagem: string };

export type HealthAccount = { accountId: string; platform: string; username?: string; status: string; canPost?: boolean; needsReconnect?: boolean; issues?: string[] };
export type ZernioTarget = { platform: string; accountId?: string | { _id?: string }; status?: string; scheduledFor?: string; publishedAt?: string | null; errorMessage?: string | null };
export type ZernioListPost = { _id: string; status: string; scheduledFor?: string; updatedAt?: string; content?: string; platforms?: ZernioTarget[] };
export type SpaceAccounts = { id: string; name: string; instagram: string | null; youtube: string | null };

export const LATE_MS = 15 * 60 * 1000;
const DAY = 24 * 3600 * 1000;
const PLAT: Record<string, string> = { instagram: "Instagram", youtube: "YouTube" };

const accId = (a: ZernioTarget["accountId"]) => (typeof a === "string" ? a : (a?._id ?? ""));

async function zget<T>(path: string, apiKey: string, f: typeof fetch): Promise<T> {
  const res = await f(`${ZERNIO_API}${path}`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Zernio ${path.split("?")[0]} respondeu ${res.status}`);
  return (await res.json()) as T;
}

export const fetchHealth = (apiKey: string, f: typeof fetch = fetch) => zget<{ accounts?: HealthAccount[] }>("/accounts/health", apiKey, f).then((r) => r.accounts ?? []);

/** status=failed atualizados nas últimas 24h e status=scheduled com data até agora (a data é conferida de novo aqui). */
export async function fetchPosts(status: "failed" | "scheduled", now: Date, apiKey: string, f: typeof fetch = fetch) {
  const q = new URLSearchParams({ status, limit: "50", fromDate: new Date(now.getTime() - 7 * DAY).toISOString() });
  if (status === "failed") q.set("updatedSince", new Date(now.getTime() - DAY).toISOString());
  else q.set("toDate", now.toISOString());
  return zget<{ posts?: ZernioListPost[] }>(`/posts?${q}`, apiKey, f).then((r) => r.posts ?? []);
}

/** Respostas do Zernio → alertas que deveriam estar abertos agora. */
export function computeAlerts(o: {
  spaces: SpaceAccounts[];
  health: HealthAccount[] | null; // null = checagem falhou
  failed: ZernioListPost[] | null;
  scheduled: ZernioListPost[] | null;
  pieceByPost: Map<string, string>;
  now: Date;
}): AlertCandidate[] {
  const out: AlertCandidate[] = [];
  const spaceByAccount = new Map<string, SpaceAccounts>();
  for (const s of o.spaces) for (const a of [s.instagram, s.youtube]) if (a) spaceByAccount.set(a, s);

  if (o.health) {
    const byId = new Map(o.health.map((a) => [a.accountId, a]));
    for (const s of o.spaces)
      for (const [plat, id] of [
        ["instagram", s.instagram],
        ["youtube", s.youtube],
      ] as const) {
        if (!id) continue;
        const a = byId.get(id);
        const bad = !a || a.needsReconnect || a.canPost === false || a.status === "error";
        if (!bad) continue;
        const why = !a ? "não aparece mais no Zernio" : a.issues?.length ? a.issues.join("; ") : a.needsReconnect ? "precisa reconectar" : "não pode publicar";
        out.push({ workspace_id: s.id, tipo: "conta_desconectada", referencia: id, piece_id: null, mensagem: `${PLAT[plat]} de ${s.name}${a?.username ? ` (@${a.username})` : ""}: ${why}.` });
      }
  }

  const postAlert = (p: ZernioListPost, tipo: AlertTipo, targets: ZernioTarget[], text: (t: ZernioTarget) => string) => {
    const t = targets.find((x) => spaceByAccount.has(accId(x.accountId)));
    if (!t) return; // post de conta que não é de nenhum espaço da FORJA
    out.push({ workspace_id: spaceByAccount.get(accId(t.accountId))!.id, tipo, referencia: p._id, piece_id: o.pieceByPost.get(p._id) ?? null, mensagem: text(t) });
  };
  const label = (p: ZernioListPost) => (p.content ? `"${p.content.slice(0, 60)}${p.content.length > 60 ? "…" : ""}"` : `post ${p._id}`);

  const since = o.now.getTime() - DAY;
  for (const p of o.failed ?? []) {
    if (p.updatedAt && Date.parse(p.updatedAt) < since) continue;
    const failedT = (p.platforms ?? []).filter((t) => t.status === "failed");
    postAlert(p, "post_falhou", failedT.length ? failedT : (p.platforms ?? []), (t) => `Falhou no ${PLAT[t.platform] ?? t.platform}: ${label(p)}${t.errorMessage ? ` — ${t.errorMessage}` : ""}.`);
  }
  const limit = o.now.getTime() - LATE_MS;
  for (const p of o.scheduled ?? []) {
    const late = (p.platforms ?? []).filter((t) => t.status !== "published" && t.status !== "cancelled" && Date.parse(t.scheduledFor ?? p.scheduledFor ?? "") < limit);
    if (!late.length) continue;
    postAlert(p, "post_atrasado", late, (t) => {
      const min = Math.round((o.now.getTime() - Date.parse(t.scheduledFor ?? p.scheduledFor!)) / 60000);
      return `Atrasado ${min} min no ${PLAT[t.platform] ?? t.platform}: ${label(p)} ainda não publicou.`;
    });
  }
  return out;
}

export const alertKey = (a: { workspace_id: string; tipo: string; referencia: string }) => `${a.workspace_id}|${a.tipo}|${a.referencia}`;

/** O que abrir e o que resolver. Só resolve tipos cuja checagem rodou (checked). */
export function diffAlerts(open: { id: string; workspace_id: string; tipo: string; referencia: string }[], current: AlertCandidate[], checked: Set<AlertTipo>) {
  const cur = new Set(current.map(alertKey));
  const opened = new Set(open.map(alertKey));
  const seen = new Set<string>();
  const toOpen = current.filter((a) => !opened.has(alertKey(a)) && !seen.has(alertKey(a)) && seen.add(alertKey(a)));
  const toResolve = open.filter((a) => checked.has(a.tipo as AlertTipo) && !cur.has(alertKey(a))).map((a) => a.id);
  return { toOpen, toResolve };
}

export const REVIEW_LATE_MS = 60 * 60 * 1000;

export type ReviewLatePiece = { id: string; space_id: string; title: string; codigo: string | null; stage: string; scheduled_at: string | null; published_at: string | null; adjustment_requested_at: string | null; adjustment_source: string | null; timezone: string };

/** Revisão atrasada: peça em Revisão, ou em Produção com ajuste do revisor, a menos de 60 min do horário (ou com o horário já passado há menos de 24h). */
export function computeReviewLate(pieces: ReviewLatePiece[], now: Date): AlertCandidate[] {
  return pieces.flatMap((p) => {
    if (!p.scheduled_at || p.published_at) return [];
    const stuck = p.stage === STAGE_REVIEW || (p.stage === STAGE_ADJUST && !!p.adjustment_requested_at && p.adjustment_source === "revisor");
    const diff = Date.parse(p.scheduled_at) - now.getTime();
    if (!stuck || diff >= REVIEW_LATE_MS || diff < -DAY) return [];
    const quando = diff < 0 ? `o horário (${hourLabel(p.scheduled_at, p.timezone)}) já passou` : `sai às ${hourLabel(p.scheduled_at, p.timezone)} (em ${Math.max(1, Math.ceil(diff / 60000))} min)`;
    const onde = p.stage === STAGE_REVIEW ? "ainda está em Revisão" : "o Hermes ainda está corrigindo";
    return [{ workspace_id: p.space_id, tipo: "revisao_atrasada" as const, referencia: `${p.id}@${p.scheduled_at}`, piece_id: p.id, mensagem: `${p.codigo ? `${p.codigo} ` : ""}"${p.title.slice(0, 60)}" ${quando} e ${onde}.` }];
  });
}
