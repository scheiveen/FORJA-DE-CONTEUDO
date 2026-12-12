"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { approvePieceCore, type ApproveResult } from "@/lib/approve";
import { addEvent } from "@/lib/data";
import { mediaFromLines, normalizePieceInput, pickStage, slugify, STAGE_ADJUST, stagesFromText } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";

async function db() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return supabase;
}

export async function approvePiece(pieceId: string): Promise<ApproveResult> {
  const supabase = await db();
  try {
    const r = await approvePieceCore(supabase, pieceId, process.env.ZERNIO_API_KEY?.trim() || undefined);
    refresh();
    return r;
  } catch (e) {
    return { ok: false, message: `Erro inesperado: ${(e as Error).message}` };
  }
}

export async function requestAdjustment(pieceId: string, note: string): Promise<ApproveResult> {
  const text = note.trim();
  if (!text) return { ok: false, message: "Escreva o que precisa mudar." };
  const supabase = await db();
  const { data: piece } = await supabase.from("pieces").select("id, stage, space:spaces(stages)").eq("id", pieceId).maybeSingle();
  if (!piece) return { ok: false, message: "Peça não encontrada." };
  const stages = (piece.space as unknown as { stages: string[] } | null)?.stages ?? [];
  const stage = pickStage(stages, STAGE_ADJUST);
  const { error } = await supabase
    .from("pieces")
    .update({ stage, adjustment_requested_at: new Date().toISOString(), adjustment_note: text.slice(0, 4000) })
    .eq("id", pieceId);
  if (error) return { ok: false, message: error.message };
  await addEvent(supabase, pieceId, "adjustment_requested", text, { from_stage: piece.stage, to_stage: stage });
  refresh();
  return { ok: true, message: `Ajuste pedido. A peça voltou para ${stage}.` };
}

export async function resolveAdjustment(pieceId: string) {
  const supabase = await db();
  await supabase.from("pieces").update({ adjustment_requested_at: null }).eq("id", pieceId);
  await addEvent(supabase, pieceId, "adjustment_resolved", "Ajuste marcado como resolvido");
  refresh();
}

export type FormState = { error?: string; ok?: string } | null;

export async function savePiece(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await db();
  const id = String(form.get("id") ?? "") || null;
  const spaceId = String(form.get("space_id") ?? "");
  const { data: space } = await supabase.from("spaces").select("*").eq("id", spaceId).maybeSingle();
  if (!space) return { error: "Escolha um espaço." };

  const raw: Record<string, unknown> = {
    title: form.get("title"),
    format: form.get("format"),
    platforms: form.getAll("platforms"),
    mode: form.get("mode"),
    scheduled_at: form.get("scheduled_at") || null,
    caption: form.get("caption") ?? "",
    youtube_title: form.get("youtube_title"),
    cover_url: form.get("cover_url"),
    media: mediaFromLines(String(form.get("media") ?? "")),
    stage: form.get("stage"),
    notes: form.get("notes"),
  };
  const parsed = normalizePieceInput(raw, { partial: false, timezone: space.timezone, stages: space.stages });
  if (!parsed.ok) return { error: parsed.error };
  const value = { ...parsed.value, media: parsed.value.media as never };

  if (id) {
    const { error } = await supabase.from("pieces").update({ ...value, space_id: space.id }).eq("id", id);
    if (error) return { error: error.message };
    await addEvent(supabase, id, "updated", "Editada no painel");
    refresh();
    return { ok: "Salvo." };
  }
  const { data, error } = await supabase
    .from("pieces")
    .insert({ ...value, title: value.title!, space_id: space.id })
    .select("id")
    .single();
  if (error) return { error: error.message };
  await addEvent(supabase, data.id, "created", "Criada no painel");
  redirect(`/pecas/${data.id}`);
}

export async function saveSpace(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await db();
  const id = String(form.get("id") ?? "") || null;
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "Dê um nome ao espaço." };
  const timezone = String(form.get("timezone") ?? "America/Sao_Paulo").trim() || "America/Sao_Paulo";
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: timezone });
  } catch {
    return { error: `Fuso inválido: ${timezone}` };
  }
  const row = {
    name,
    timezone,
    stages: stagesFromText(String(form.get("stages") ?? "")),
    zernio_instagram_account_id: String(form.get("ig") ?? "").trim() || null,
    zernio_youtube_account_id: String(form.get("yt") ?? "").trim() || null,
  };
  if (id) {
    const { error } = await supabase.from("spaces").update(row).eq("id", id);
    if (error) return { error: error.message };
    refresh();
    return { ok: "Espaço salvo." };
  }
  const slug = slugify(String(form.get("slug") ?? "") || name);
  if (!slug) return { error: "Nome precisa ter letras ou números." };
  const { count } = await supabase.from("spaces").select("id", { count: "exact", head: true });
  const { error } = await supabase.from("spaces").insert({ ...row, slug, position: count ?? 0 });
  if (error) return { error: error.code === "23505" ? `Já existe um espaço com o endereço "${slug}".` : error.message };
  refresh();
  return { ok: `Espaço ${name} criado.` };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
