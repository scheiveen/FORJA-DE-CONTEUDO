// Integrações por espaço (cada cliente com as próprias chaves) e regras da marca.
// Só lógica pura: ler o segredo fica em integracoes-server.ts (chave secreta).

import { ZERNIO_API } from "./zernio";

export type Provider = "zernio" | "elevenlabs" | "heygen" | "higgsfield";
export const PROVIDERS: Provider[] = ["zernio", "elevenlabs", "heygen", "higgsfield"];
export const isProvider = (v: unknown): v is Provider => typeof v === "string" && (PROVIDERS as string[]).includes(v);

type Campo = { key: string; label: string };
export const PROVIDER_INFO: Record<Provider, { label: string; para: string; opcional: boolean; campos: Campo[]; testa: boolean }> = {
  zernio: { label: "Zernio", para: "Agendar e publicar no Instagram e no YouTube, métricas e saúde das contas.", opcional: false, campos: [], testa: true },
  elevenlabs: { label: "ElevenLabs", para: "Voz da narração que o Hermes gera.", opcional: false, campos: [{ key: "voice_id", label: "voice_id" }], testa: true },
  heygen: { label: "HeyGen", para: "Vídeo com avatar (opcional).", opcional: true, campos: [], testa: true },
  higgsfield: { label: "Higgsfield", para: "Imagem e vídeo gerados (opcional).", opcional: true, campos: [], testa: false },
};

export type IntegracaoRow = { provider: string; meta: unknown; status: string; last_tested_at: string | null; last_error: string | null };

/** Meta sem segredo: só os campos do provedor, texto curto. */
export function limparMeta(provider: Provider, raw: Record<string, unknown>) {
  const out: Record<string, string> = {};
  for (const c of PROVIDER_INFO[provider].campos) {
    const v = String(raw[c.key] ?? "").trim().slice(0, 200);
    if (v) out[c.key] = v;
  }
  return out;
}

export const metaObj = (m: unknown): Record<string, string> => (m && typeof m === "object" && !Array.isArray(m) ? (m as Record<string, string>) : {});
export const mascara = (meta: unknown) => (metaObj(meta).final ? `•••• ${metaObj(meta).final}` : "••••");

type F = typeof fetch;
export type Teste = { ok: true; info?: string } | { ok: false; error: string };

async function chamar(url: string, headers: Record<string, string>, f: F): Promise<Response | string> {
  try {
    return await f(url, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch (e) {
    return `sem resposta (${(e as Error).message})`;
  }
}

const motivo = (res: Response) => (res.status === 401 || res.status === 403 ? "chave recusada (401/403)" : `HTTP ${res.status}`);

/** Chamada leve para saber se a chave funciona. Nunca devolve a chave. */
export async function testarConexao(provider: Provider, key: string, f: F = fetch): Promise<Teste> {
  if (provider === "zernio") {
    const r = await listarContasZernio(key, f);
    return r.ok ? { ok: true, info: `${r.contas.length} conta(s) na chave` } : r;
  }
  if (provider === "elevenlabs") {
    const res = await chamar("https://api.elevenlabs.io/v1/user", { "xi-api-key": key }, f);
    if (typeof res === "string") return { ok: false, error: res };
    return res.ok ? { ok: true } : { ok: false, error: motivo(res) };
  }
  if (provider === "heygen") {
    const res = await chamar("https://api.heygen.com/v2/user/remaining_quota", { "X-Api-Key": key }, f);
    if (typeof res === "string") return { ok: false, error: res };
    return res.ok ? { ok: true } : { ok: false, error: motivo(res) };
  }
  return { ok: false, error: "Teste automático não disponível para este provedor." };
}

export type ContaZernio = { id: string; platform: string; nome: string };

/** GET /accounts: as contas que a chave enxerga (para escolher o Instagram e o YouTube do espaço). */
export async function listarContasZernio(key: string, f: F = fetch): Promise<{ ok: true; contas: ContaZernio[] } | { ok: false; error: string }> {
  const res = await chamar(`${ZERNIO_API}/accounts`, { Authorization: `Bearer ${key}` }, f);
  if (typeof res === "string") return { ok: false, error: res };
  if (!res.ok) return { ok: false, error: motivo(res) };
  const body = (await res.json().catch(() => null)) as { accounts?: unknown[] } | unknown[] | null;
  const list = (Array.isArray(body) ? body : (body?.accounts ?? [])) as { _id?: string; id?: string; platform?: string; username?: string; displayName?: string; name?: string }[];
  const contas = list
    .map((a) => ({ id: String(a._id ?? a.id ?? ""), platform: String(a.platform ?? ""), nome: String(a.username ? `@${a.username}` : (a.displayName ?? a.name ?? "")) }))
    .filter((a) => a.id);
  return { ok: true, contas };
}

// ---------------------------------------------------------------- marca

export type Marca = {
  tom_de_voz: string;
  publico: string;
  cores: string[];
  fontes: string;
  palavras_proibidas: string[];
  temas_vetados: string[];
  cta_padrao: string;
  cases: { texto: string; link: string | null }[];
  perfil: string;
  narracao: string;
  notas: string;
};

const txt = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lista = (v: unknown, max = 50): string[] => {
  const arr = Array.isArray(v) ? v : typeof v === "string" ? v.split(/\r?\n|,/) : [];
  return [...new Set(arr.map((x) => txt(x, 200)).filter(Boolean))].slice(0, max);
};
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Normaliza a marca vinda do formulário ou do banco. Cor fora de #hex é descartada; case sem texto também. */
export function normalizarMarca(raw: unknown): Marca {
  const r = metaObj(raw) as Record<string, unknown>;
  const casesRaw = Array.isArray(r.cases) ? r.cases : typeof r.cases === "string" ? parseCases(r.cases) : [];
  const perfil = txt(r.perfil, 100).replace(/^@*/, "");
  return {
    tom_de_voz: txt(r.tom_de_voz),
    publico: txt(r.publico),
    cores: lista(r.cores, 12).map((c) => (c.startsWith("#") ? c : `#${c}`)).filter((c) => HEX.test(c)),
    fontes: txt(r.fontes, 300),
    palavras_proibidas: lista(r.palavras_proibidas),
    temas_vetados: lista(r.temas_vetados),
    cta_padrao: txt(r.cta_padrao, 500),
    cases: (casesRaw as unknown[])
      .map((c) => metaObj(c) as Record<string, unknown>)
      .map((c) => ({ texto: txt(c.texto, 500), link: /^https?:\/\//.test(txt(c.link, 500)) ? txt(c.link, 500) : null }))
      .filter((c) => c.texto)
      .slice(0, 30),
    perfil: perfil ? `@${perfil}` : "",
    narracao: txt(r.narracao, 1000),
    notas: txt(r.notas, 4000),
  };
}

/** Uma linha por case: "texto | https://link" (link opcional). */
export function parseCases(text: string) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [texto, ...rest] = l.split("|");
      return { texto: texto.trim(), link: rest.join("|").trim() || null };
    });
}

export const casesParaTexto = (cases: Marca["cases"]) => cases.map((c) => (c.link ? `${c.texto} | ${c.link}` : c.texto)).join("\n");

// ---------------------------------------------------------------- pronto para produzir

export type Passo = { id: string; label: string; ok: boolean; dica: string; aba: "geral" | "marca" | "integracoes" };

/**
 * O que falta para o espaço produzir. zernioPronto = tem chave (própria, ou a do servidor para espaço antigo) e conta.
 * Zernio é o único passo que bloqueia Aprovar/Agendar.
 */
export function checklist(o: {
  marca: Marca;
  integracoes: IntegracaoRow[];
  usaChaveEnv: boolean;
  envKey: boolean;
  instagram: string | null;
  youtube: string | null;
}): { passos: Passo[]; zernioPronto: boolean; pronto: boolean } {
  const z = o.integracoes.find((i) => i.provider === "zernio");
  const temChave = !!z ? z.status !== "erro" : o.usaChaveEnv && o.envKey;
  const temConta = !!(o.instagram || o.youtube);
  const zernioPronto = temChave && temConta;
  const el = o.integracoes.find((i) => i.provider === "elevenlabs");
  const passos: Passo[] = [
    { id: "marca", label: "Marca: tom de voz e CTA", ok: !!(o.marca.tom_de_voz && o.marca.cta_padrao), dica: "Preencha tom de voz e CTA padrão em Marca.", aba: "marca" },
    {
      id: "zernio",
      label: "Zernio conectado",
      ok: temChave,
      dica: z?.status === "erro" ? `A chave do Zernio deu erro no teste: ${z.last_error ?? "teste de novo"}.` : "Cadastre a chave do Zernio em Integrações.",
      aba: "integracoes",
    },
    { id: "contas", label: "Conta do Instagram ou do YouTube escolhida", ok: temConta, dica: "Em Integrações → Zernio, use Buscar contas e escolha.", aba: "integracoes" },
    { id: "voz", label: "ElevenLabs com voice_id", ok: !!el && el.status !== "erro" && !!metaObj(el.meta).voice_id, dica: "Cadastre a chave e o voice_id do ElevenLabs (o Hermes usa para a narração).", aba: "integracoes" },
  ];
  return { passos, zernioPronto, pronto: passos.every((p) => p.ok) };
}

/** Mensagem quando Aprovar/Agendar não pode publicar porque o espaço não tem Zernio. */
export const SEM_ZERNIO = (espaco: string) => `O espaço ${espaco} não tem o Zernio conectado (Espaços → ${espaco} → Integrações). Nada foi enviado ao Zernio.`;

/** Limite de GET .../segredo por espaço e provedor (o Hermes deve guardar a chave durante o trabalho). */
export const LEITURAS_POR_MINUTO = 30;
