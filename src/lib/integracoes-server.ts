import "server-only";
import type { DB } from "./data";
import type { Provider } from "./integracoes";
import { createAdminClient } from "./supabase/admin";

// Único lugar do painel que lê o segredo de uma integração: chave secreta + função integracao_segredo (só service_role).

type SpaceKeyInfo = { id: string; usa_chave_env?: boolean | null };

/** Valor da chave do espaço no Vault, ou null se o espaço não cadastrou (ou o banco ainda não tem a migration). */
export async function segredoDoEspaco(spaceId: string, provider: Provider, admin: DB = createAdminClient()): Promise<string | null> {
  const { data, error } = await admin.rpc("integracao_segredo", { p_space: spaceId, p_provider: provider });
  if (error) {
    console.error("[integracoes] leitura do segredo falhou", provider, error.message);
    return null;
  }
  return data ?? null;
}

/**
 * Chave do Zernio do espaço: a integração dele; sem integração, ZERNIO_API_KEY só para espaço antigo (usa_chave_env).
 * Espaço novo sem Zernio conectado fica sem chave: Aprovar/Agendar avisam em vez de publicar na conta de outro.
 */
export async function zernioKeyFor(space: SpaceKeyInfo, admin?: DB): Promise<string | undefined> {
  const own = await segredoDoEspaco(space.id, "zernio", admin);
  if (own) return own;
  // undefined = banco sem a coluna ainda: comporta-se como antes
  return space.usa_chave_env !== false ? process.env.ZERNIO_API_KEY?.trim() || undefined : undefined;
}

/** Cache por espaço para quem resolve várias peças ou espaços na mesma chamada (excluir em lote, crons). */
export function zernioKeys(admin: DB = createAdminClient()) {
  const cache = new Map<string, Promise<string | undefined>>();
  return (space: SpaceKeyInfo) => {
    if (!cache.has(space.id)) cache.set(space.id, zernioKeyFor(space, admin));
    return cache.get(space.id)!;
  };
}

/** Chave do Zernio para a peça (pelo espaço dela). */
export async function zernioKeyForPiece(db: DB, pieceId: string): Promise<string | undefined> {
  const { data } = await db.from("pieces").select("space:spaces(*)").eq("id", pieceId).maybeSingle();
  const space = data?.space as unknown as SpaceKeyInfo | null;
  return space ? zernioKeyFor(space) : undefined;
}

/**
 * Resultado de usar a chave do espaço num cron. erro = abre (ou mantém) o alerta integracao_erro e marca a integração com erro;
 * null = deu certo: resolve o alerta e marca conectado. Sem integração própria (chave do servidor), só mexe no alerta.
 */
export async function registrarIntegracao(db: DB, spaceId: string, provider: Provider, erro: string | null, spaceName = "") {
  const now = new Date().toISOString();
  if (erro) {
    const { error } = await db.from("alerts").insert({
      workspace_id: spaceId,
      tipo: "integracao_erro",
      referencia: provider,
      piece_id: null,
      mensagem: `${provider === "zernio" ? "Zernio" : provider}${spaceName ? ` de ${spaceName}` : ""}: ${erro.slice(0, 300)}`,
    });
    if (error && error.code !== "23505") console.error("[integracoes] alerta", error.message);
    await db.from("space_integrations").update({ status: "erro", last_error: erro.slice(0, 500), last_tested_at: now }).eq("space_id", spaceId).eq("provider", provider);
    return;
  }
  await db.from("alerts").update({ resolvido_em: now }).eq("workspace_id", spaceId).eq("tipo", "integracao_erro").eq("referencia", provider).is("resolvido_em", null);
  await db.from("space_integrations").update({ status: "conectado", last_error: null, last_tested_at: now }).eq("space_id", spaceId).eq("provider", provider).neq("status", "conectado");
}
