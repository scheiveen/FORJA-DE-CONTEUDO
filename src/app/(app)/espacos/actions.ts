"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { isProvider, limparMeta, listarContasZernio, normalizarMarca, testarConexao, type ContaZernio, type Provider } from "@/lib/integracoes";
import { segredoDoEspaco } from "@/lib/integracoes-server";
import { createClient } from "@/lib/supabase/server";

export type Resultado = { ok: boolean; message: string };

async function sessao() {
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return { db, ator: String(data.claims.email ?? "painel") };
}

const UUID = /^[0-9a-f-]{36}$/i;

/** Regras da marca (Espaços → espaço → Marca). */
export async function salvarMarca(_prev: Resultado | null, form: FormData): Promise<Resultado> {
  const { db } = await sessao();
  const spaceId = String(form.get("space_id") ?? "");
  if (!UUID.test(spaceId)) return { ok: false, message: "Espaço inválido." };
  const marca = normalizarMarca({
    tom_de_voz: form.get("tom_de_voz"),
    publico: form.get("publico"),
    cores: form.get("cores"),
    fontes: form.get("fontes"),
    palavras_proibidas: form.get("palavras_proibidas"),
    temas_vetados: form.get("temas_vetados"),
    cta_padrao: form.get("cta_padrao"),
    cases: form.get("cases"),
    perfil: form.get("perfil"),
    narracao: form.get("narracao"),
    notas: form.get("notas"),
  });
  const { error } = await db.from("spaces").update({ marca }).eq("id", spaceId);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: "Marca salva. O Hermes lê em GET /api/hermes/spaces/<espaço>." };
}

/**
 * Cadastrar ou trocar a chave (segredo vazio = mantém a chave e só atualiza voice_id/contas).
 * O valor vai direto para o Vault pela função integracao_salvar; nunca volta para o navegador.
 */
export async function salvarIntegracao(_prev: Resultado | null, form: FormData): Promise<Resultado> {
  const { db, ator } = await sessao();
  const spaceId = String(form.get("space_id") ?? "");
  const provider = String(form.get("provider") ?? "");
  if (!UUID.test(spaceId) || !isProvider(provider)) return { ok: false, message: "Dados inválidos." };
  const segredo = String(form.get("segredo") ?? "").trim();
  if (/\s/.test(segredo)) return { ok: false, message: "A chave não pode ter espaços." };

  const { data: atual } = await db.from("space_integrations").select("id").eq("space_id", spaceId).eq("provider", provider).maybeSingle();
  const { data: space } = await db.from("spaces").select("usa_chave_env").eq("id", spaceId).maybeSingle();
  // espaço antigo na chave do servidor: dá para escolher as contas sem cadastrar chave própria
  const soContas = !atual && !segredo && provider === "zernio" && !!space?.usa_chave_env;
  if (!atual && !segredo && !soContas) return { ok: false, message: "Cole a chave." };
  if (!soContas) {
    const meta = limparMeta(provider, Object.fromEntries(form.entries()));
    const { error } = await db.rpc("integracao_salvar", { p_space: spaceId, p_provider: provider, p_secret: segredo, p_meta: meta });
    if (error) return { ok: false, message: error.message.includes("curta") ? "Chave curta demais." : error.message };
  }

  if (provider === "zernio") {
    const ig = String(form.get("ig") ?? "").trim() || null;
    const yt = String(form.get("yt") ?? "").trim() || null;
    const { error: e2 } = await db.from("spaces").update({ zernio_instagram_account_id: ig, zernio_youtube_account_id: yt }).eq("id", spaceId);
    if (e2) return { ok: false, message: e2.message };
  }
  refresh();
  if (!segredo) return { ok: true, message: "Salvo." };
  const t = await testar(db, ator, spaceId, provider);
  return { ok: t.ok, message: `Chave ${atual ? "trocada" : "salva"}. ${t.message}` };
}

async function testar(db: Awaited<ReturnType<typeof createClient>>, ator: string, spaceId: string, provider: Provider): Promise<Resultado> {
  const chave = await segredoDoEspaco(spaceId, provider);
  const { data: space } = await db.from("spaces").select("usa_chave_env").eq("id", spaceId).maybeSingle();
  // espaço antigo sem integração própria: testa a chave do servidor
  const servidor = !chave && provider === "zernio" && space?.usa_chave_env ? process.env.ZERNIO_API_KEY?.trim() : undefined;
  const key = chave ?? servidor;
  if (!key) return { ok: false, message: "Nenhuma chave cadastrada." };

  const r = await testarConexao(provider, key);
  const agora = new Date().toISOString();
  if (chave) await db.from("space_integrations").update({ status: r.ok ? "conectado" : "erro", last_tested_at: agora, last_error: r.ok ? null : r.error }).eq("space_id", spaceId).eq("provider", provider);
  await db.from("integration_events").insert({ space_id: spaceId, provider, acao: "teste", ator, ok: r.ok, detalhe: r.ok ? (r.info ?? null) : r.error });
  if (r.ok) await db.from("alerts").update({ resolvido_em: agora }).eq("workspace_id", spaceId).eq("tipo", "integracao_erro").eq("referencia", provider).is("resolvido_em", null);
  return r.ok ? { ok: true, message: `Conexão ok${r.info ? ` (${r.info})` : ""}${servidor ? " com a chave do servidor" : ""}.` } : { ok: false, message: `Falhou: ${r.error}` };
}

export async function testarIntegracao(spaceId: string, provider: string): Promise<Resultado> {
  const { db, ator } = await sessao();
  if (!UUID.test(spaceId) || !isProvider(provider)) return { ok: false, message: "Dados inválidos." };
  const r = await testar(db, ator, spaceId, provider);
  refresh();
  return r;
}

export async function removerIntegracao(spaceId: string, provider: string): Promise<Resultado> {
  const { db } = await sessao();
  if (!UUID.test(spaceId) || !isProvider(provider)) return { ok: false, message: "Dados inválidos." };
  const { error } = await db.rpc("integracao_remover", { p_space: spaceId, p_provider: provider });
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: "Integração removida e chave apagada do Vault." };
}

/** Contas que a chave enxerga: a chave colada agora (ainda não salva) ou a guardada do espaço. */
export async function buscarContasZernio(spaceId: string, chaveDigitada: string): Promise<{ ok: true; contas: ContaZernio[] } | { ok: false; message: string }> {
  const { db } = await sessao();
  if (!UUID.test(spaceId)) return { ok: false, message: "Espaço inválido." };
  let key = chaveDigitada.trim();
  if (!key) {
    key = (await segredoDoEspaco(spaceId, "zernio")) ?? "";
    if (!key) {
      const { data: space } = await db.from("spaces").select("usa_chave_env").eq("id", spaceId).maybeSingle();
      if (space?.usa_chave_env) key = process.env.ZERNIO_API_KEY?.trim() ?? "";
    }
  }
  if (!key) return { ok: false, message: "Cole a chave do Zernio primeiro." };
  const r = await listarContasZernio(key);
  return r.ok ? r : { ok: false, message: r.error };
}

/** Logo do espaço: o navegador sobe o arquivo no Storage (sessão) e aqui só grava a referência. null = remover. */
export async function salvarLogo(spaceId: string, ref: string | null): Promise<Resultado> {
  const { db } = await sessao();
  if (!UUID.test(spaceId)) return { ok: false, message: "Espaço inválido." };
  if (ref !== null && !/^storage:\/\/[\w./-]+\.(png|jpe?g|webp)$/i.test(ref)) return { ok: false, message: "Use PNG, JPG ou WebP." };
  const { error } = await db.from("spaces").update({ logo_url: ref }).eq("id", spaceId);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: ref ? "Logo salva." : "Logo removida." };
}
