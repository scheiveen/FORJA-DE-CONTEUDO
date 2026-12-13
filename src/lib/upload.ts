// Upload do navegador para o bucket privado (sessão do usuário, RLS). Devolve "storage://<caminho>".
import { MEDIA_BUCKET, STORAGE_PREFIX } from "./media";
import { createClient } from "./supabase/client";

export async function uploadToStorage(file: File, spaceSlug: string): Promise<{ ok: true; ref: string } | { ok: false; error: string }> {
  const safe = file.name.normalize("NFD").replace(/[^\w.-]+/g, "-");
  const path = `${spaceSlug}/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID().slice(0, 8)}-${safe}`;
  const { error } = await createClient().storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  return error ? { ok: false, error: error.message } : { ok: true, ref: STORAGE_PREFIX + path };
}
