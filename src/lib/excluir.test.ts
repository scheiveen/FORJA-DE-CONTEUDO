import { describe, expect, it, vi } from "vitest";
import { deletePiecesCore } from "./excluir";

type Row = Record<string, unknown>;
function fakeDb(pieces: Row[], requests: Row[]) {
  const deleted: string[] = [];
  const updates: Row[] = [];
  const db = {
    from(table: string) {
      const q: Record<string, unknown> = {};
      q.select = () => q;
      q.in = async () => ({ data: pieces, error: null });
      q.overlaps = async (_c: string, ids: string[]) => ({ data: requests.filter((r) => (r.piece_ids as string[]).some((i) => ids.includes(i))), error: null });
      q.delete = () => ({ eq: async (_c: string, id: string) => (deleted.push(id), { error: null }) });
      q.update = (v: Row) => ({ eq: async (_c: string, id: string) => (updates.push({ table, id, ...v }), { error: null }) });
      return q;
    },
  };
  return { db: db as never, deleted, updates };
}

describe("excluir peças", () => {
  it("cancela no Zernio o que está agendado, apaga e tira do pedido", async () => {
    const { db, deleted, updates } = fakeDb(
      [
        { id: "a", codigo: "RE01", published_at: null, zernio_post_ids: { instagram: "z1" } },
        { id: "b", codigo: "RE02", published_at: "2026-12-01T00:00:00Z", zernio_post_ids: { instagram: "z2" } },
      ],
      [{ id: "r1", piece_ids: ["a", "x"] }],
    );
    const cancel = vi.fn(async () => ({ ok: true as const }));
    const r = await deletePiecesCore(db, ["a", "b"], async () => "k", cancel);
    expect(r).toEqual({ deleted: ["a", "b"], errors: [] });
    expect(cancel).toHaveBeenCalledTimes(1); // a publicada não é tirada do ar
    expect(deleted).toEqual(["a", "b"]);
    expect(updates).toEqual([{ table: "requests", id: "r1", piece_ids: ["x"] }]);
  });

  it("não apaga se não conseguir cancelar no Zernio", async () => {
    const { db, deleted } = fakeDb([{ id: "a", codigo: "RE01", published_at: null, zernio_post_ids: { instagram: "z1" } }], []);
    const cancel = vi.fn(async () => ({ ok: false as const, error: "Zernio respondeu 500" }));
    const r = await deletePiecesCore(db, ["a"], async () => "k", cancel);
    expect(r.deleted).toEqual([]);
    expect(r.errors[0]).toContain("RE01");
    expect(deleted).toEqual([]);
    expect((await deletePiecesCore(db, ["a"], async () => undefined, cancel)).errors[0]).toContain("sem o Zernio conectado");
  });
});
