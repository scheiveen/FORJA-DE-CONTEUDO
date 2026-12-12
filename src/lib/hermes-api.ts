import "server-only";
import { checkHermesToken, unauthorized } from "./hermes-auth";
import { createAdminClient } from "./supabase/admin";
import type { DB } from "./data";

export type HermesCtx = { db: DB; tokenName: string };

/** Envolve um handler da API do Hermes: token obrigatório, erros viram JSON. */
export function hermesRoute<A extends unknown[]>(handler: (req: Request, ctx: HermesCtx, ...args: A) => Promise<Response>) {
  return async (req: Request, ...args: A) => {
    try {
      const tokenName = await checkHermesToken(req);
      if (!tokenName) return unauthorized();
      return await handler(req, { db: createAdminClient(), tokenName }, ...args);
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const bad = (error: string, status = 400) => Response.json({ error }, { status });

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
