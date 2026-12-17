import { describe, expect, it, vi } from "vitest";
import { casesParaTexto, checklist, limparMeta, listarContasZernio, mascara, normalizarMarca, parseCases, testarConexao } from "./integracoes";

const res = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

describe("normalizarMarca", () => {
  it("limpa listas, cores e cases", () => {
    const m = normalizarMarca({
      tom_de_voz: "  direto ",
      cores: "#0b0b0c, 2E6BFF, azul, #12",
      palavras_proibidas: "série\nBlack\n\nsérie",
      temas_vetados: ["IA falhando", ""],
      cases: "Loja X dobrou | https://x.com/a\nSem link\n | https://só-link",
      perfil: "@@rush",
    });
    expect(m.tom_de_voz).toBe("direto");
    expect(m.cores).toEqual(["#0b0b0c", "#2E6BFF"]);
    expect(m.palavras_proibidas).toEqual(["série", "Black"]);
    expect(m.temas_vetados).toEqual(["IA falhando"]);
    expect(m.cases).toEqual([
      { texto: "Loja X dobrou", link: "https://x.com/a" },
      { texto: "Sem link", link: null },
    ]);
    expect(m.perfil).toBe("@rush");
  });
  it("aceita lixo sem quebrar", () => {
    expect(normalizarMarca(null).cores).toEqual([]);
    expect(normalizarMarca({ cases: [{ texto: "a", link: "javascript:x" }] }).cases).toEqual([{ texto: "a", link: null }]);
  });
  it("cases ida e volta", () => {
    const cases = [{ texto: "A", link: "https://a" }, { texto: "B", link: null }];
    expect(parseCases(casesParaTexto(cases))).toEqual(cases);
  });
});

describe("meta sem segredo", () => {
  it("guarda só os campos do provedor", () => {
    expect(limparMeta("elevenlabs", { voice_id: " v1 ", segredo: "sk_x", space_id: "s" })).toEqual({ voice_id: "v1" });
    expect(limparMeta("zernio", { voice_id: "v1", segredo: "k" })).toEqual({});
  });
  it("máscara mostra só o final", () => {
    expect(mascara({ final: "1234" })).toBe("•••• 1234");
    expect(mascara(null)).toBe("••••");
  });
});

describe("checklist do espaço", () => {
  const marca = normalizarMarca({ tom_de_voz: "x", cta_padrao: "y" });
  const base = { marca, integracoes: [], usaChaveEnv: false, envKey: true, instagram: "ig", youtube: null };
  it("espaço novo sem Zernio não publica, mesmo com chave no servidor", () => {
    const c = checklist(base);
    expect(c.zernioPronto).toBe(false);
    expect(c.passos.find((p) => p.id === "zernio")!.ok).toBe(false);
  });
  it("espaço antigo usa a chave do servidor", () => {
    expect(checklist({ ...base, usaChaveEnv: true }).zernioPronto).toBe(true);
    expect(checklist({ ...base, usaChaveEnv: true, envKey: false }).zernioPronto).toBe(false);
  });
  it("chave própria com erro bloqueia; sem conta também", () => {
    const z = { provider: "zernio", meta: {}, status: "erro", last_tested_at: null, last_error: "401" };
    expect(checklist({ ...base, integracoes: [z] }).zernioPronto).toBe(false);
    expect(checklist({ ...base, integracoes: [{ ...z, status: "conectado" }] }).zernioPronto).toBe(true);
    expect(checklist({ ...base, integracoes: [{ ...z, status: "conectado" }], instagram: null }).zernioPronto).toBe(false);
  });
  it("pronto = tudo ok, inclusive a voz", () => {
    const z = { provider: "zernio", meta: {}, status: "conectado", last_tested_at: null, last_error: null };
    const el = { provider: "elevenlabs", meta: { voice_id: "v" }, status: "pendente", last_tested_at: null, last_error: null };
    expect(checklist({ ...base, integracoes: [z] }).pronto).toBe(false);
    expect(checklist({ ...base, integracoes: [z, el] }).pronto).toBe(true);
  });
});

describe("testar conexão", () => {
  it("Zernio: lista as contas da chave", async () => {
    const f = vi.fn(async () => res(200, { accounts: [{ _id: "a1", platform: "instagram", username: "rush" }, { _id: "a2", platform: "youtube", displayName: "Rush TV" }] }));
    expect(await listarContasZernio("k", f as never)).toEqual({
      ok: true,
      contas: [
        { id: "a1", platform: "instagram", nome: "@rush" },
        { id: "a2", platform: "youtube", nome: "Rush TV" },
      ],
    });
    expect(f.mock.calls[0]).toMatchObject(["https://zernio.com/api/v1/accounts", { headers: { Authorization: "Bearer k" } }]);
    expect(await testarConexao("zernio", "k", f as never)).toEqual({ ok: true, info: "2 conta(s) na chave" });
  });
  it("ElevenLabs e HeyGen: 401 vira erro claro, sem a chave na mensagem", async () => {
    const f = vi.fn(async () => res(401));
    const r = await testarConexao("elevenlabs", "sk_segredo", f as never);
    expect(r).toEqual({ ok: false, error: "chave recusada (401/403)" });
    expect(f.mock.calls[0]).toMatchObject(["https://api.elevenlabs.io/v1/user", { headers: { "xi-api-key": "sk_segredo" } }]);
    expect(await testarConexao("heygen", "k", vi.fn(async () => res(200)) as never)).toEqual({ ok: true });
  });
  it("rede fora e provedor sem teste", async () => {
    const f = vi.fn(async () => {
      throw new Error("timeout");
    });
    expect(await testarConexao("elevenlabs", "k", f as never)).toEqual({ ok: false, error: "sem resposta (timeout)" });
    expect((await testarConexao("higgsfield", "k")).ok).toBe(false);
  });
});
