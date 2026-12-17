import "server-only";
import type { QueueItem } from "@/components/queue-card";
import { urgentLabel } from "./avisos";
import type { PieceView } from "./data";
import { FORMAT_LABEL, STAGE_APPROVED, STAGE_PUBLISHED, STAGE_SCHEDULED, zernioIds } from "./pieces";
import { hourLabel, toLocalNaive } from "./time";
import type { Format } from "./zernio";

export function toQueueItem(p: PieceView, now: Date): QueueItem {
  const ids = zernioIds(p.zernio_post_ids);
  const scheduled = p.platforms.length > 0 && p.platforms.every((pl) => ids[pl]);
  return {
    id: p.id,
    title: p.title,
    codigo: p.codigo,
    hour: p.scheduled_at ? hourLabel(p.scheduled_at, p.space.timezone) : "Sem horário",
    when: p.scheduled_at ? toLocalNaive(new Date(p.scheduled_at), p.space.timezone).slice(0, 16) : "",
    spaceName: p.space.name,
    format: p.format,
    formatLabel: FORMAT_LABEL[p.format as Format] ?? p.format,
    platforms: p.platforms,
    mode: p.mode,
    stage: p.stage,
    caption: p.caption,
    media: p.resolvedMedia,
    cover: p.resolvedCover,
    adjustmentNote: p.adjustment_requested_at ? p.adjustment_note : null,
    adjustmentSource: p.adjustment_requested_at ? (p.adjustment_source === "revisor" ? "revisor" : "erick") : null,
    reviewRound: p.review_round,
    maxRounds: p.space.review_max_rounds,
    scheduled,
    approved: p.stage === STAGE_APPROVED && !scheduled,
    done: p.stage === STAGE_SCHEDULED || p.stage === STAGE_PUBLISHED,
    urgent: urgentLabel(p, now),
    semZernio: p.zernioOk === false ? p.space.name : null,
  };
}
