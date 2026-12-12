// Mídia do Storage → Zernio: na aprovação, cada arquivo storage:// é copiado para o Zernio
// pelo upload presignado (POST /media/presign + PUT), e o post usa a publicUrl do Zernio,
// que não expira. URLs https:// externas passam como estão.
// A cópia é por streaming (download do Storage direto no PUT), sem carregar o vídeo inteiro na memória
// nem passar pelo navegador: não esbarra no limite de corpo de server action.

import { inferMediaType, isStorageRef, storagePath } from "./media";
import { ZERNIO_API } from "./zernio";

type FetchLike = typeof fetch;

const CONTENT_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export function contentTypeFor(filename: string, fallback?: string | null) {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (CONTENT_TYPES[ext]) return CONTENT_TYPES[ext];
  if (fallback && fallback !== "application/octet-stream") return fallback;
  return inferMediaType(filename) === "video" ? "video/mp4" : "image/jpeg";
}

export class ZernioUploadError extends Error {}

/**
 * Copia um arquivo (lido de sourceUrl, ex.: signed URL curta do Storage) para o Zernio.
 * Devolve a publicUrl do Zernio.
 */
export async function copyToZernio(args: { sourceUrl: string; filename: string; apiKey: string; fetchImpl?: FetchLike }): Promise<string> {
  const f = args.fetchImpl ?? fetch;
  const name = args.filename.split("/").pop() || "arquivo";

  const src = await f(args.sourceUrl);
  if (!src.ok || !src.body) throw new ZernioUploadError(`não consegui ler ${name} do Storage (${src.status})`);
  const size = Number(src.headers.get("content-length"));
  if (!Number.isFinite(size) || size <= 0) throw new ZernioUploadError(`o Storage não informou o tamanho de ${name}`);
  const contentType = contentTypeFor(name, src.headers.get("content-type"));

  const pr = await f(`${ZERNIO_API}/media/presign`, {
    method: "POST",
    headers: { Authorization: `Bearer ${args.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ filename: name, contentType, size }),
  });
  if (!pr.ok) {
    await src.body.cancel().catch(() => {});
    throw new ZernioUploadError(`Zernio recusou o upload de ${name} (${pr.status}): ${(await pr.text()).slice(0, 200)}`);
  }
  const { uploadUrl, publicUrl } = (await pr.json()) as { uploadUrl?: string; publicUrl?: string };
  if (!uploadUrl || !publicUrl) {
    await src.body.cancel().catch(() => {});
    throw new ZernioUploadError(`Zernio não devolveu URL de upload para ${name}`);
  }

  let put = await f(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType, "Content-Length": String(size) },
    body: src.body,
    duplex: "half",
  } as RequestInit);
  if (!put.ok) {
    // plano B: o destino recusou o streaming; baixa de novo e manda o arquivo inteiro de uma vez
    const again = await f(args.sourceUrl);
    if (again.ok) put = await f(uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: await again.arrayBuffer() });
  }
  if (!put.ok) throw new ZernioUploadError(`falhou o envio de ${name} ao Zernio (${put.status}): ${(await put.text()).slice(0, 200)}`);
  return publicUrl;
}

/**
 * Troca cada storage:// da lista pela URL pública do Zernio (um upload por caminho, em paralelo).
 * `sign` gera uma signed URL curta do Storage só para o servidor ler o arquivo.
 */
export async function uploadStorageRefs(
  urls: (string | null | undefined)[],
  sign: (path: string) => Promise<string | null>,
  apiKey: string,
  fetchImpl?: FetchLike,
): Promise<Map<string, string>> {
  const refs = [...new Set(urls.filter((u): u is string => !!u && isStorageRef(u)))];
  const out = new Map<string, string>();
  await Promise.all(
    refs.map(async (ref) => {
      const path = storagePath(ref);
      const signed = await sign(path);
      if (!signed) throw new ZernioUploadError(`não achei ${path.split("/").pop()} no Storage`);
      out.set(ref, await copyToZernio({ sourceUrl: signed, filename: path, apiKey, fetchImpl }));
    }),
  );
  return out;
}
