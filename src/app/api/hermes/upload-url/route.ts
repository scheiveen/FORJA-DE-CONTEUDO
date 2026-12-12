import { bad, hermesRoute, readJson } from "@/lib/hermes-api";
import { MEDIA_BUCKET, STORAGE_PREFIX } from "@/lib/media";
import { slugify } from "@/lib/pieces";

// POST /api/hermes/upload-url  {filename, space?}  → URL assinada para PUT do arquivo no bucket privado
export const POST = hermesRoute(async (req, { db }) => {
  const body = await readJson(req);
  const filename = typeof body?.filename === "string" ? body.filename.trim() : "";
  if (!filename) return bad("filename é obrigatório");
  const space = typeof body?.space === "string" ? slugify(body.space) || "geral" : "geral";
  const safe = filename.normalize("NFD").replace(/[^\w.-]+/g, "-").slice(-120);
  const path = `${space}/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID().slice(0, 8)}-${safe}`;
  const { data, error } = await db.storage.from(MEDIA_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return bad(error?.message ?? "Falha ao gerar URL", 500);
  return Response.json({ url: STORAGE_PREFIX + path, path, upload_url: data.signedUrl, token: data.token });
});
