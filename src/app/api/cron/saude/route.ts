import { timingSafeEqual } from "node:crypto";
import { STAGE_ADJUST, zernioIds } from "@/lib/pieces";
import { STAGE_REVIEW } from "@/lib/revisor";
import { computeAlerts, computeReviewLate, diffAlerts, fetchHealth, fetchPosts, REVIEW_LATE_MS, type AlertTipo } from "@/lib/saude";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

// GET /api/cron/saude — consulta o Zernio, abre alertas novos e resolve os que sumiram.
// Vercel chama 1x/dia (vercel.json); o Hermes chama de hora em hora com o mesmo CRON_SECRET.
// A revisão atrasada só depende do banco: roda mesmo sem ZERNIO_API_KEY (que continua respondendo 503).
export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const apiKey = process.env.ZERNIO_API_KEY?.trim();

  const db = createAdminClient();
  const now = new Date();
  const errors: string[] = [];
  const safe = <T>(p: Promise<T>) => p.catch((e: Error) => (errors.push(e.message), null));
  const [health, failed, scheduled, { data: spaces }, { data: pieces }, { data: open }, late] = await Promise.all([
    apiKey ? safe(fetchHealth(apiKey)) : null,
    apiKey ? safe(fetchPosts("failed", now, apiKey)) : null,
    apiKey ? safe(fetchPosts("scheduled", now, apiKey)) : null,
    db.from("spaces").select("id, name, timezone, zernio_instagram_account_id, zernio_youtube_account_id"),
    db
      .from("pieces")
      .select("id, zernio_post_ids")
      .neq("zernio_post_ids", "{}")
      .gte("scheduled_at", new Date(now.getTime() - 30 * 86400e3).toISOString()),
    db.from("alerts").select("id, workspace_id, tipo, referencia").is("resolvido_em", null),
    db
      .from("pieces")
      .select("id, space_id, title, codigo, stage, scheduled_at, published_at, adjustment_requested_at, adjustment_source")
      .in("stage", [STAGE_REVIEW, STAGE_ADJUST])
      .is("published_at", null)
      .gte("scheduled_at", new Date(now.getTime() - 86400e3).toISOString())
      .lt("scheduled_at", new Date(now.getTime() + REVIEW_LATE_MS).toISOString()),
  ]);

  const tzBySpace = new Map((spaces ?? []).map((s) => [s.id, s.timezone]));
  const pieceByPost = new Map<string, string>();
  for (const p of pieces ?? []) for (const id of Object.values(zernioIds(p.zernio_post_ids))) pieceByPost.set(id, p.id);
  const lateAlerts = late.error ? [] : computeReviewLate(late.data.map((p) => ({ ...p, timezone: tzBySpace.get(p.space_id) ?? "America/Sao_Paulo" })), now);
  if (late.error) errors.push(late.error.message);

  // revisão atrasada: um alerta por peça e horário, nunca reaberto depois de resolvido
  let lateNew = lateAlerts;
  if (lateAlerts.length) {
    const { data: seen } = await db
      .from("alerts")
      .select("referencia")
      .eq("tipo", "revisao_atrasada")
      .in(
        "referencia",
        lateAlerts.map((a) => a.referencia),
      );
    const done = new Set((seen ?? []).map((a) => a.referencia));
    lateNew = lateAlerts.filter((a) => !done.has(a.referencia));
  }

  const current = [
    ...computeAlerts({
      spaces: (spaces ?? []).map((s) => ({ id: s.id, name: s.name, instagram: s.zernio_instagram_account_id, youtube: s.zernio_youtube_account_id })),
      health,
      failed,
      scheduled,
      pieceByPost,
      now,
    }),
    ...lateAlerts,
  ];
  const checked = new Set<AlertTipo>([
    ...(health ? (["conta_desconectada"] as const) : []),
    ...(failed ? (["post_falhou"] as const) : []),
    ...(scheduled ? (["post_atrasado"] as const) : []),
    ...(late.error ? [] : (["revisao_atrasada"] as const)),
  ]);
  const diff = diffAlerts(open ?? [], current, checked);
  const lateKeys = new Set(lateNew.map((a) => a.referencia));
  const toOpen = diff.toOpen.filter((a) => a.tipo !== "revisao_atrasada" || lateKeys.has(a.referencia));
  const { toResolve } = diff;

  // um por um: o índice único parcial (alerta aberto) recusa duplicata se duas chamadas rodarem juntas (23505 = já existe)
  for (const a of toOpen) {
    const { error } = await db.from("alerts").insert(a);
    if (error && error.code !== "23505") errors.push(error.message);
  }
  if (toResolve.length) await db.from("alerts").update({ resolvido_em: now.toISOString() }).in("id", toResolve);
  const summary = { opened: toOpen.length, resolved: toResolve.length, open: (open?.length ?? 0) + toOpen.length - toResolve.length, errors };
  if (!apiKey) return Response.json({ error: "ZERNIO_API_KEY não configurada", ...summary }, { status: 503 });
  return Response.json(summary, { status: errors.length && !checked.size ? 502 : 200 });
}
