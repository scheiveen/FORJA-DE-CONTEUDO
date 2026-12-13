import { describe, expect, it, vi } from "vitest";
import { applyReview, sendBackToReview } from "./review-flow";
import { parseReviewPayload, reviewNote, stageAfterReview, stageOnSave } from "./revisor";

vi.mock("server-only", () => ({}));

describe("parseReviewPayload", () => {
  it("aceita o parecer completo e normaliza", () => {
    const r = parseReviewPayload(
      {
        nota: "6,54",
        problemas: [
          { tipo: "gancho", segundo: "1.5", descricao: " Logo parado " },
          { descricao: "Sem fonte", segundo: null },
        ],
        sugestoes: [" Trocar CTA ", ""],
        medidas: { lufs: -14, duracao: "42", palavras_proibidas: ["série"] },
        versao: "2026-12-13T10:00:00Z",
      },
      7,
    );
    expect(r).toEqual({
      ok: true,
      value: {
        nota: 6.5,
        aprovado: false,
        problemas: [
          { tipo: "gancho", segundo: 1.5, descricao: "Logo parado" },
          { tipo: "geral", descricao: "Sem fonte" },
        ],
        sugestoes: ["Trocar CTA"],
        medidas: { lufs: -14, duracao: 42, palavras_proibidas: ["série"] },
        revisor: "hermes-revisor",
        versao: "2026-12-13T10:00:00Z",
        resumo: null,
      },
    });
  });
  it("aprovado padrão segue a nota mínima", () => {
    expect(parseReviewPayload({ nota: 7 }, 7)).toMatchObject({ ok: true, value: { aprovado: true, problemas: [], sugestoes: [], medidas: {} } });
  });
  it.each([
    [{}, /nota/],
    [{ nota: 11 }, /nota/],
    [{ nota: 8, aprovado: "sim" }, /aprovado/],
    [{ nota: 8, problemas: "nenhum" }, /problemas deve ser uma lista/],
    [{ nota: 8, problemas: [{ tipo: "x" }] }, /descricao é obrigatória/],
    [{ nota: 8, problemas: [{ descricao: "x", segundo: "meio" }] }, /segundo deve ser número/],
    [{ nota: 8, problemas: [{ descricao: "x", segundo: -1 }] }, /segundo inválido/],
    [{ nota: 8, sugestoes: [1] }, /sugestoes/],
    [{ nota: 8, medidas: [] }, /medidas deve ser um objeto/],
    [{ nota: 8, medidas: { lufs: "alto" } }, /medidas.lufs/],
    [{ nota: 8, medidas: { palavras_proibidas: "série" } }, /palavras_proibidas/],
  ])("recusa %j", (body, err) => {
    const r = parseReviewPayload(body as Record<string, unknown>, 7);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(err);
  });
});

describe("etapas", () => {
  it("nota decide; só move antes da aprovação e fora do Zernio", () => {
    expect(stageAfterReview("Revisão", 7, 7, false)).toBe("aguardando");
    expect(stageAfterReview("Revisão", 6.9, 7, false)).toBe("producao");
    expect(stageAfterReview("Aguardando aprovação", 5, 7, false)).toBe("producao");
    expect(stageAfterReview("Produção", 9, 7, false)).toBeNull();
    expect(stageAfterReview("Revisão", 3, 7, true)).toBeNull();
  });
  it("revisor desligado pula Revisão ao salvar", () => {
    expect(stageOnSave("Revisão", false)).toEqual({ stage: "Aguardando aprovação", skipped: true });
    expect(stageOnSave("Revisão", true)).toEqual({ stage: "Revisão", skipped: false });
    expect(stageOnSave(undefined, false)).toEqual({ stage: undefined, skipped: false });
  });
  it("nota do histórico traz o segundo de cada problema", () => {
    expect(reviewNote({ nota: 5.5, resumo: "Fraco.", problemas: [{ tipo: "gancho", segundo: 65, descricao: "parado" }], sugestoes: ["x"] }, 7)).toBe(
      "Revisor (nota 5,5/10, mínimo 7): Fraco.\n- [gancho] 1:05 parado\nSugestões:\n- x",
    );
  });
});

// banco falso: guarda o que foi gravado
function fakeDb() {
  const writes: { table: string; op: string; payload: Record<string, unknown> }[] = [];
  const from = (table: string) => {
    let op = "select";
    let payload: Record<string, unknown> = {};
    const result = () => {
      if (op !== "select") writes.push({ table, op, payload });
      return { data: op === "insert" && table === "piece_reviews" ? { id: "rev-1", ...payload } : null, error: null };
    };
    const q = {
      select: () => q,
      eq: () => q,
      insert: (p: Record<string, unknown>) => ((op = "insert"), (payload = p), q),
      update: (p: Record<string, unknown>) => ((op = "update"), (payload = p), q),
      single: async () => result(),
      then: (ok: (v: unknown) => unknown) => Promise.resolve(result()).then(ok),
    };
    return q;
  };
  return { db: { from } as never, writes };
}

const space = { stages: ["Pauta", "Revisão", "Produção", "Aguardando aprovação", "Agendado"], review_min_score: 7, review_criteria: "- Gancho" };
const piece = { id: "p1", stage: "Revisão", updated_at: "2026-12-13T10:00:00Z", zernio_post_ids: {} };
const payload = (nota: number) => {
  const r = parseReviewPayload({ nota, problemas: [{ tipo: "ritmo", segundo: 12, descricao: "Parado 2 s" }], sugestoes: ["Cortar"] }, 7);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe("applyReview (fluxo de etapas)", () => {
  it("nota boa: grava o parecer e vai para Aguardando aprovação", async () => {
    const { db, writes } = fakeDb();
    const out = await applyReview(db, piece, space, payload(8));
    expect(out.stage).toBe("Aguardando aprovação");
    expect(writes[0]).toMatchObject({ table: "piece_reviews", payload: { piece_id: "p1", nota: 8, versao: "2026-12-13T10:00:00Z", revisor: "hermes-revisor", min_score: 7 } });
    expect(writes.filter((w) => w.table === "pieces").map((w) => w.payload.stage)).toEqual(["Aguardando aprovação"]);
  });
  it("nota baixa: volta para Produção com os problemas no histórico e no ajuste", async () => {
    const { db, writes } = fakeDb();
    expect((await applyReview(db, piece, space, payload(5))).stage).toBe("Produção");
    const upd = writes.find((w) => w.table === "pieces")!.payload;
    expect(upd).toMatchObject({ stage: "Produção", approved_at: null });
    expect(upd.adjustment_note).toContain("- [ritmo] 0:12 Parado 2 s");
    const ev = writes.find((w) => w.table === "piece_events")!.payload;
    expect(ev).toMatchObject({ kind: "reviewed", actor: "hermes-revisor" });
    expect(String(ev.message)).toContain("0:12 Parado 2 s");
  });
  it("peça agendada no Zernio só registra o parecer", async () => {
    const { db, writes } = fakeDb();
    expect((await applyReview(db, { ...piece, stage: "Agendado", zernio_post_ids: { instagram: "z1" } }, space, payload(2))).stage).toBe("Agendado");
    expect(writes.some((w) => w.table === "pieces")).toBe(false);
  });
  it("Revisar de novo devolve para Revisão", async () => {
    const { db, writes } = fakeDb();
    await sendBackToReview(db, "p1", space.stages);
    expect(writes[0]).toMatchObject({ table: "pieces", payload: { stage: "Revisão" } });
  });
});
