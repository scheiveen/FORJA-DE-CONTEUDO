import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { capaPath, salvarCapaRede } from "./capa-rede";

function fakeDb(error: unknown = null) {
  const upload = vi.fn(async () => ({ error }));
  return { db: { storage: { from: () => ({ upload }) } } as unknown as SupabaseClient, upload };
}
const dest = { spaceSlug: "eduardo", pieceId: "p1", platform: "instagram" };

describe("capa da rede", () => {
  it("monta o caminho no bucket", () => {
    expect(capaPath("eduardo", "p1", "instagram", "image/webp")).toBe("eduardo/rede/p1-instagram.webp");
    expect(capaPath("../x", "p1", "youtube", "image/gif")).toBe("x/rede/p1-youtube.jpg");
  });

  it("baixa a imagem e grava no Storage", async () => {
    const { db, upload } = fakeDb();
    const f = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } }));
    expect(await salvarCapaRede(db, "https://cdn/x.jpg", dest, f as unknown as typeof fetch)).toBe("storage://eduardo/rede/p1-instagram.jpg");
    expect((upload.mock.calls[0] as unknown[])[2]).toEqual({ contentType: "image/jpeg", upsert: true });
  });

  it("ignora o que não é imagem, erro do CDN e falha no upload", async () => {
    const html = vi.fn(async () => new Response("<html>", { headers: { "content-type": "text/html" } }));
    expect(await salvarCapaRede(fakeDb().db, "https://cdn/x", dest, html as unknown as typeof fetch)).toBeNull();
    const gone = vi.fn(async () => new Response("", { status: 403, headers: { "content-type": "image/jpeg" } }));
    expect(await salvarCapaRede(fakeDb().db, "https://cdn/x", dest, gone as unknown as typeof fetch)).toBeNull();
    const ok = vi.fn(async () => new Response(new Uint8Array([1]), { headers: { "content-type": "image/png" } }));
    expect(await salvarCapaRede(fakeDb({ message: "x" }).db, "https://cdn/x", dest, ok as unknown as typeof fetch)).toBeNull();
  });
});
