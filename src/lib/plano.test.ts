import { describe, expect, it } from "vitest";
import { checklistResumo, parsePlano, planoStatus, readPlano, scriptOnSave } from "./plano";

const full = {
  gancho: " Seu cliente reclama do mesmo atraso toda semana ",
  legenda: "Legenda\n\nLink na bio.",
  roteiro: "Cena 1: ...",
  formato: "reel 3D",
  duracao: 42,
  storyboard: [
    { n: 1, texto_na_tela: "Sábado, 10h", imagem: "https://cdn.test/c1.jpg", observacao: "fundo claro" },
    { texto_na_tela: "A Bia esqueceu", imagem: "storage://rush/c2.png" },
  ],
  referencias: ["https://cdn.test/r1.jpg", "storage://rush/r2.jpg"],
  checklist: [
    { regra: "Gancho com número", ok: true },
    { regra: "Sem link na bio", ok: false },
  ],
};

describe("parsePlano", () => {
  it("normaliza textos, duração em segundos, número da cena e campos opcionais", () => {
    const r = parsePlano(full);
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    expect(r.value).toEqual({
      gancho: "Seu cliente reclama do mesmo atraso toda semana",
      legenda: "Legenda\n\nLink na bio.",
      roteiro: "Cena 1: ...",
      formato: "reel 3D",
      duracao: "42s",
      storyboard: [
        { n: 1, texto_na_tela: "Sábado, 10h", imagem: "https://cdn.test/c1.jpg", observacao: "fundo claro" },
        { n: 2, texto_na_tela: "A Bia esqueceu", imagem: "storage://rush/c2.png", observacao: null },
      ],
      referencias: ["https://cdn.test/r1.jpg", "storage://rush/r2.jpg"],
      checklist: full.checklist,
    });
    expect(readPlano(r.value)).toEqual(r.value); // o que foi gravado lê igual
    expect(checklistResumo(r.value.checklist)).toBe("1 de 2 regras ok");
    expect(checklistResumo([])).toBeNull();
  });

  it("só o gancho já é um plano; vazio, lista errada, 5 referências, URL http e ok não booleano dão erro", () => {
    expect(parsePlano({ gancho: "Só o gancho" })).toMatchObject({ ok: true, value: { storyboard: [], referencias: [], checklist: [], duracao: null } });
    expect(parsePlano(null)).toMatchObject({ ok: false });
    expect(parsePlano({})).toMatchObject({ ok: false, error: expect.stringMatching(/gancho, roteiro ou storyboard/) });
    expect(parsePlano({ gancho: "x", storyboard: "cena" })).toMatchObject({ ok: false, error: expect.stringMatching(/storyboard deve ser uma lista/) });
    expect(parsePlano({ gancho: "x", referencias: [1, 2, 3, 4, 5].map((i) => `https://cdn.test/${i}.jpg`) })).toMatchObject({ ok: false, error: expect.stringMatching(/até 4/) });
    expect(parsePlano({ gancho: "x", referencias: ["http://inseguro.test/a.jpg"] })).toMatchObject({ ok: false });
    expect(parsePlano({ gancho: "x", storyboard: [{ imagem: "javascript:alert(1)" }] })).toMatchObject({ ok: false, error: expect.stringMatching(/storyboard\[0\]\.imagem/) });
    expect(parsePlano({ gancho: "x", checklist: [{ regra: "r", ok: "sim" }] })).toMatchObject({ ok: false, error: expect.stringMatching(/true ou false/) });
    expect(readPlano(null)).toBeNull();
  });
});

describe("planoStatus e scriptOnSave", () => {
  const base = { plano: { gancho: "x" }, adjustment_requested_at: null, adjustment_source: null, roteiro_aprovado_em: null };
  it("pendente em Roteiro; ajuste quando o Erick pediu mudança; aprovado só em Produção com a aprovação", () => {
    expect(planoStatus({ ...base, stage: "Roteiro" })).toBe("pendente");
    expect(planoStatus({ ...base, stage: "Roteiro", adjustment_requested_at: "2026-12-15T10:00:00Z", adjustment_source: "roteiro" })).toBe("ajuste");
    expect(planoStatus({ ...base, stage: "Produção", roteiro_aprovado_em: "2026-12-15T10:00:00Z" })).toBe("aprovado");
    expect(planoStatus({ ...base, stage: "Produção" })).toBeNull(); // Produção sem ter passado pela aprovação
    expect(planoStatus({ ...base, stage: "Revisão", roteiro_aprovado_em: "2026-12-15T10:00:00Z" })).toBeNull(); // já renderizou
    expect(planoStatus({ ...base, plano: null, stage: "Roteiro" })).toBeNull();
  });
  it("espaço que não exige aprovação: peça com plano em Roteiro vai direto para Produção; o resto fica como está", () => {
    expect(scriptOnSave("Roteiro", true, false)).toEqual({ stage: "Produção", skipped: true });
    expect(scriptOnSave("Roteiro", true, true)).toEqual({ stage: "Roteiro", skipped: false });
    expect(scriptOnSave("Roteiro", false, false)).toEqual({ stage: "Roteiro", skipped: false });
    expect(scriptOnSave("Revisão", true, false)).toEqual({ stage: "Revisão", skipped: false });
    expect(scriptOnSave(undefined, true, false)).toEqual({ stage: undefined, skipped: false });
  });
});
