import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSpaces, makeSigner } from "./data";
import { resolveUrl } from "./media";
import { createClient } from "./supabase/server";

// Espaço ativo (multi-cliente): escolhido no seletor abaixo da logo, guardado no cookie. Toda tela mostra e cria só nele.
export const ESPACO_COOKIE = "forja_espaco";

/** Todos os espaços (seletor e tela Espaços) e o ativo: o do cookie, ou o primeiro. Uma consulta por requisição. */
export const espacos = cache(async () => {
  const db = await createClient();
  const todos = await getSpaces(db);
  const id = (await cookies()).get(ESPACO_COOKIE)?.value;
  const ativo = todos.find((s) => s.id === id) ?? todos[0] ?? null;
  // logo no bucket privado: signed URL de 1h
  const sign = await makeSigner(db, todos.map((s) => s.logo_url));
  const logos = new Map(await Promise.all(todos.map(async (s) => [s.id, await resolveUrl(s.logo_url, sign)] as const)));
  return { todos, ativo, logo: (spaceId: string) => logos.get(spaceId) ?? null };
});

/** Lista com só o espaço ativo: as telas que montam `bySpace` e os formulários passam a ver um espaço só. */
export async function spacesAtivos() {
  const { ativo } = await espacos();
  return ativo ? [ativo] : [];
}

/** id do espaço ativo para filtrar as consultas (uuid que não existe = nada, se ainda não há espaço). */
export async function ativoId() {
  return (await espacos()).ativo?.id ?? "00000000-0000-0000-0000-000000000000";
}
