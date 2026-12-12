import { describe, expect, it, vi } from "vitest";
import { contentTypeFor, copyToZernio, uploadStorageRefs, ZernioUploadError } from "./zernio-media";

const bytes = new TextEncoder().encode("conteudo-do-video");

function fakeFetch(opts: { putStatus?: number[] } = {}) {
  const puts = [...(opts.putStatus ?? [200])];
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.startsWith("https://storage.test/")) return new Response(bytes, { headers: { "content-length": String(bytes.length), "content-type": "application/octet-stream" } });
    if (url.endsWith("/media/presign")) return Response.json({ uploadUrl: "https://upload.test/put", publicUrl: `https://media.zernio.com/${JSON.parse(String(init?.body)).filename}` });
    if (url === "https://upload.test/put") return new Response("", { status: puts.shift() ?? 200 });
    return new Response("?", { status: 404 });
  });
  return { f: f as unknown as typeof fetch, calls };
}

describe("contentTypeFor", () => {
  it("usa a extensão antes do content-type genérico do Storage", () => {
    expect(contentTypeFor("a/b/v.MP4", "application/octet-stream")).toBe("video/mp4");
    expect(contentTypeFor("capa.jpg", null)).toBe("image/jpeg");
    expect(contentTypeFor("sem-ext", "image/png")).toBe("image/png");
  });
});

describe("copyToZernio", () => {
  it("presign com tamanho e tipo, PUT por streaming, devolve a publicUrl", async () => {
    const { f, calls } = fakeFetch();
    const url = await copyToZernio({ sourceUrl: "https://storage.test/v.mp4", filename: "rush/2026-12-14/ab-v.mp4", apiKey: "k", fetchImpl: f });
    expect(url).toBe("https://media.zernio.com/ab-v.mp4");
    const presign = calls[1];
    expect(presign.url).toBe("https://zernio.com/api/v1/media/presign");
    expect(JSON.parse(String(presign.init?.body))).toEqual({ filename: "ab-v.mp4", contentType: "video/mp4", size: bytes.length });
    expect((presign.init?.headers as Record<string, string>).Authorization).toBe("Bearer k");
    const put = calls[2];
    expect(put.init?.method).toBe("PUT");
    expect((put.init?.headers as Record<string, string>)["Content-Length"]).toBe(String(bytes.length));
    expect(put.init?.body).toBeInstanceOf(ReadableStream);
  });

  it("se o streaming falha, tenta de novo com o arquivo inteiro", async () => {
    const { f, calls } = fakeFetch({ putStatus: [501, 200] });
    await copyToZernio({ sourceUrl: "https://storage.test/v.mp4", filename: "v.mp4", apiKey: "k", fetchImpl: f });
    const puts = calls.filter((c) => c.url === "https://upload.test/put");
    expect(puts).toHaveLength(2);
    expect(puts[1].init?.body).toBeInstanceOf(ArrayBuffer);
  });

  it("erro claro quando o upload não vai", async () => {
    const { f } = fakeFetch({ putStatus: [403, 403] });
    await expect(copyToZernio({ sourceUrl: "https://storage.test/v.mp4", filename: "v.mp4", apiKey: "k", fetchImpl: f })).rejects.toThrow(ZernioUploadError);
  });
});

describe("uploadStorageRefs", () => {
  it("sobe só storage:// (uma vez por caminho) e ignora https externo", async () => {
    const { f, calls } = fakeFetch();
    const sign = async (p: string) => `https://storage.test/${p}`;
    const out = await uploadStorageRefs(["storage://rush/v.mp4", "https://cdn.test/x.jpg", "storage://rush/capa.jpg", "storage://rush/v.mp4", null], sign, "k", f);
    expect(Object.fromEntries(out)).toEqual({
      "storage://rush/v.mp4": "https://media.zernio.com/v.mp4",
      "storage://rush/capa.jpg": "https://media.zernio.com/capa.jpg",
    });
    expect(calls.filter((c) => c.url.endsWith("/media/presign"))).toHaveLength(2);
    expect(calls.some((c) => c.url.startsWith("https://cdn.test"))).toBe(false);
  });

  it("arquivo que não existe no Storage vira erro", async () => {
    const { f } = fakeFetch();
    await expect(uploadStorageRefs(["storage://rush/sumiu.mp4"], async () => null, "k", f)).rejects.toThrow(/não achei sumiu.mp4/);
  });
});
