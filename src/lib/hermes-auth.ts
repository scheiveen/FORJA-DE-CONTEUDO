import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "./supabase/admin";

export function sha256Hex(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/** Confere o Bearer contra o hash em api_tokens. Devolve o nome do token ou null. */
export async function checkHermesToken(request: Request): Promise<string | null> {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token || token.length < 32) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("api_tokens").select("id, name").eq("token_hash", sha256Hex(token)).maybeSingle();
  if (!data) return null;
  await admin.from("api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return data.name;
}

export function unauthorized() {
  return Response.json({ error: "Token inválido. Use Authorization: Bearer $FORJA_HERMES_TOKEN" }, { status: 401 });
}
