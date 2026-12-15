import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Authorization: Bearer $CRON_SECRET (a Vercel manda nos crons; o Hermes também pode chamar). */
export function cronAuthorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const a = Buffer.from(req.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
