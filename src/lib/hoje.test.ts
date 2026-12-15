import { describe, expect, it } from "vitest";
import { notasCopyExec, passoDe, PASSOS } from "./hoje";
import { parseReviewPayload } from "./revisor";

describe("passoDe", () => {
  it("mapeia etapa para Peguei → Roteiro → Render → Revisão → Pronto", () => {
    expect([null, "Pauta", "Roteiro", "Produção", "Revisão", "Aguardando aprovação", "Agendado"].map((s) => PASSOS[passoDe(s)])).toEqual([
      "Peguei",
      "Peguei",
      "Roteiro",
      "Render",
      "Revisão",
      "Pronto",
      "Pronto",
    ]);
  });
});

describe("notasCopyExec", () => {
  it("mostra só o que veio", () => {
    expect(notasCopyExec({})).toBeNull();
    expect(notasCopyExec({ nota_copy: 8.5 })).toBe("Copy 8,5");
    expect(notasCopyExec({ nota_copy: 8, nota_execucao: 7 })).toBe("Copy 8 · Execução 7");
  });
  it("o parecer do Hermes aceita as duas notas em medidas", () => {
    const r = parseReviewPayload({ nota: 8, medidas: { nota_copy: "8,5", nota_execucao: 7 } }, 7);
    expect(r.ok && r.value.medidas).toEqual({ nota_copy: 8.5, nota_execucao: 7 });
  });
});
