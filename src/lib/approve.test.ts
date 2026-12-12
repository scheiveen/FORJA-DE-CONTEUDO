import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("approvePieceCore", () => {
  it("sem ZERNIO_API_KEY devolve erro claro e não toca no banco", async () => {
    const { approvePieceCore } = await import("./approve");
    const db = new Proxy({}, { get: () => { throw new Error("não devia acessar o banco"); } });
    const r = await approvePieceCore(db as never, "p1", undefined);
    expect(r).toEqual({ ok: false, message: "ZERNIO_API_KEY não está configurada no servidor. Nada foi enviado ao Zernio." });
  });
});
