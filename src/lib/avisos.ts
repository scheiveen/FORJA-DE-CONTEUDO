// Avisos: peça sem aprovação com horário em menos de 2h (ou que já passou) ganha selo vermelho.

import { STAGE_PUBLISHED, STAGE_SCHEDULED, zernioIds } from "./pieces";

export const URGENT_MS = 2 * 60 * 60 * 1000;

type Approvable = { stage: string; approved_at?: string | null; published_at?: string | null; platforms: string[]; zernio_post_ids?: unknown };

/** Aprovada = aprovada no painel, já agendada/publicada, ou com post no Zernio em todas as plataformas. */
export function isApproved(p: Approvable) {
  if (p.approved_at || p.published_at || p.stage === STAGE_SCHEDULED || p.stage === STAGE_PUBLISHED) return true;
  const ids = zernioIds(p.zernio_post_ids);
  return p.platforms.length > 0 && p.platforms.every((pl) => ids[pl]);
}

/** Texto do selo ("sai em 1h20", "horário passou") ou null. */
export function urgentLabel(p: Approvable & { scheduled_at: string | null }, now: Date): string | null {
  if (!p.scheduled_at || isApproved(p)) return null;
  const diff = Date.parse(p.scheduled_at) - now.getTime();
  if (diff >= URGENT_MS) return null;
  if (diff < 0) return "horário passou";
  const min = Math.max(1, Math.ceil(diff / 60000));
  return min < 60 ? `sai em ${min} min` : `sai em ${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
}
