import { timingSafeEqual } from "node:crypto";
import { zernioIds } from "@/lib/pieces";
import { computeAlerts, diffAlerts, fetchHealth, fetchPosts, type AlertTipo } from "@/lib/saude";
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
export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const apiKey = process.env.ZERNIO_API_KEY?.trim();
  if (!apiKey) return Response.json({ error: "ZERNIO_API_KEY não configurada" }, { status: 503 });

  const db = createAdminClient();
  const now = new Date();
  const errors: string[] = [];
  const safe = <T>(p: Promise<T>) => p.catch((e: Error) => (errors.push(e.message), null));
  const [health, failed, scheduled, { data: spaces }, { data: pieces }, { data: open }] = await Promise.all([
    safe(fetchHealth(apiKey)),
    safe(fetchPosts("failed", now, apiKey)),
    safe(fetchPosts("scheduled", now, apiKey)),
    db.from("spaces").select("id, name, zernio_instagram_account_id, zernio_youtube_account_id"),
    db
      .from("pieces")
      .select("id, zernio_post_ids")
      .neq("zernio_post_ids", "{}")
      .gte("scheduled_at", new Date(now.getTime() - 30 * 86400e3).toISOString()),
    db.from("alerts").select("id, workspace_id, tipo, referencia").is("resolvido_em", null),
  ]);

  const pieceByPost = new Map<string, string>();
  for (const p of pieces ?? []) for (const id of Object.values(zernioIds(p.zernio_post_ids))) pieceByPost.set(id, p.id);
  const current = computeAlerts({
    spaces: (spaces ?? []).map((s) => ({ id: s.id, name: s.name, instagram: s.zernio_instagram_account_id, youtube: s.zernio_youtube_account_id })),
    health,
    failed,
    scheduled,
    pieceByPost,
    now,
  });
  const checked = new Set<AlertTipo>([...(health ? (["conta_desconectada"] as const) : []), ...(failed ? (["post_falhou"] as const) : []), ...(scheduled ? (["post_atrasado"] as const) : [])]);
  const { toOpen, toResolve } = diffAlerts(open ?? [], current, checked);

  // um por um: o índice único parcial (alerta aberto) recusa duplicata se duas chamadas rodarem juntas (23505 = já existe)
  for (const a of toOpen) {
    const { error } = await db.from("alerts").insert(a);
    if (error && error.code !== "23505") errors.push(error.message);
  }
  if (toResolve.length) await db.from("alerts").update({ resolvido_em: now.toISOString() }).in("id", toResolve);
  return Response.json(
    { opened: toOpen.length, resolved: toResolve.length, open: (open?.length ?? 0) + toOpen.length - toResolve.length, errors },
    { status: errors.length && !checked.size ? 502 : 200 },
  );
}
