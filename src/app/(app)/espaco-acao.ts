"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ESPACO_COOKIE } from "@/lib/espaco-ativo";
import { createClient } from "@/lib/supabase/server";

/** Troca o espaço ativo (seletor abaixo da logo) e volta para a Hoje do espaço. */
export async function trocarEspaco(spaceId: string) {
  const db = await createClient();
  const { data: auth } = await db.auth.getClaims();
  if (!auth?.claims) redirect("/login");
  const { data } = await db.from("spaces").select("id").eq("id", spaceId).maybeSingle();
  if (!data) return;
  (await cookies()).set(ESPACO_COOKIE, data.id, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/");
}
