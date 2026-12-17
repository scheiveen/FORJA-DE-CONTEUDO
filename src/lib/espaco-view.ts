import "server-only";
import type { DB, Space } from "./data";
import { checklist, mascara, metaObj, normalizarMarca, PROVIDERS, type IntegracaoRow } from "./integracoes";

/** Integrações (sem segredo) e checklist "Pronto para produzir" de cada espaço, pela sessão (RLS). */
export async function espacosComStatus(db: DB, spaces: Space[]) {
  const { data } = await db.from("space_integrations").select("space_id, provider, meta, status, last_tested_at, last_error");
  const env = !!process.env.ZERNIO_API_KEY?.trim();
  return spaces.map((s) => {
    const rows: IntegracaoRow[] = (data ?? []).filter((r) => r.space_id === s.id);
    const marca = normalizarMarca(s.marca);
    const check = checklist({ marca, integracoes: rows, usaChaveEnv: s.usa_chave_env !== false, envKey: env, instagram: s.zernio_instagram_account_id, youtube: s.zernio_youtube_account_id });
    const integracoes = PROVIDERS.map((p) => {
      const r = rows.find((x) => x.provider === p);
      return {
        provider: p,
        conectada: !!r,
        servidor: !r && p === "zernio" && s.usa_chave_env !== false && env,
        status: r?.status ?? null,
        mascara: mascara(r?.meta),
        meta: metaObj(r?.meta),
        testadoEm: r?.last_tested_at ?? null,
        erro: r?.last_error ?? null,
      };
    });
    return { space: s, marca, integracoes, ...check };
  });
}
