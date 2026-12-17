"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ESPACO_COOKIE } from "@/lib/espaco-ativo";
import { approvePieceCore, schedulePieceCore, syncScheduledCore, type ApproveResult } from "@/lib/approve";
import { addEvent } from "@/lib/data";
import { deletePiecesCore } from "@/lib/excluir";
import { zernioKeyFor, zernioKeyForPiece, zernioKeys } from "@/lib/integracoes-server";
import { mediaFromLines, normalizePieceInput, pickStage, slugify, STAGE_ADJUST, STAGE_SCRIPT, stagesFromText, zernioIds } from "@/lib/pieces";
import { readPlano } from "@/lib/plano";
import { sendBackToReview } from "@/lib/review-flow";
import { parseChatInput } from "@/lib/chat";
import { DEFAULT_MAX_ROUNDS } from "@/lib/revisor";
import { isStatus, normalizeRequestInput, statusAfterErickReply } from "@/lib/requests";
import { createClient } from "@/lib/supabase/server";
import { deleteZernioPost } from "@/lib/zernio";

async function db() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return supabase;
}

export async function approvePiece(pieceId: string): Promise<ApproveResult> {
  const supabase = await db();
  try {
    const r = await approvePieceCore(supabase, pieceId, await zernioKeyForPiece(supabase, pieceId));
    refresh();
    return r;
  } catch (e) {
    return { ok: false, message: `Erro inesperado: ${(e as Error).message}` };
  }
}

/** Agendar uma peça Aprovada: `when` = "YYYY-MM-DDTHH:mm" no fuso do espaço, ou `agora` para postar já. */
export async function schedulePiece(pieceId: string, when: string | null, agora = false): Promise<ApproveResult> {
  const supabase = await db();
  try {
    const r = await schedulePieceCore(supabase, pieceId, agora ? { agora: true } : { scheduled_at: when || undefined }, await zernioKeyForPiece(supabase, pieceId));
    refresh();
    return { ok: r.ok, message: r.message };
  } catch (e) {
    return { ok: false, message: `Erro inesperado: ${(e as Error).message}` };
  }
}

export async function requestAdjustment(pieceId: string, note: string): Promise<ApproveResult> {
  const text = note.trim();
  if (!text) return { ok: false, message: "Escreva o que precisa mudar." };
  const supabase = await db();
  const { data: piece } = await supabase.from("pieces").select("id, stage, published_at, zernio_post_ids, space:spaces(*)").eq("id", pieceId).maybeSingle();
  if (!piece) return { ok: false, message: "Peça não encontrada." };
  if (piece.published_at) return { ok: false, message: "A peça já foi publicada. Ajuste não tira o post do ar." };
  const pieceSpace = piece.space as unknown as { id: string; name: string; stages: string[]; usa_chave_env?: boolean } | null;
  const stages = pieceSpace?.stages ?? [];
  const stage = pickStage(stages, STAGE_ADJUST);

  // já agendada: cancela no Zernio para a versão antiga não sair
  const ids = zernioIds(piece.zernio_post_ids);
  const warnings: string[] = [];
  if (Object.keys(ids).length) {
    const apiKey = pieceSpace ? await zernioKeyFor(pieceSpace) : undefined;
    if (!apiKey) return { ok: false, message: `A peça já está agendada no Zernio e o espaço ${pieceSpace?.name ?? ""} está sem o Zernio conectado para cancelar. Nada mudou.` };
    for (const [platform, postId] of Object.entries(ids)) {
      const r = await deleteZernioPost(postId, apiKey);
      if (r.ok) {
        delete ids[platform];
        await addEvent(supabase, pieceId, "zernio_deleted", `Post cancelado no Zernio (${platform})`, { platform, post_id: postId });
      } else warnings.push(`${platform}: ${r.error}`);
    }
  }

  const { error } = await supabase
    .from("pieces")
    .update({ stage, adjustment_requested_at: new Date().toISOString(), adjustment_note: text.slice(0, 4000), adjustment_source: "erick", review_round: 0, zernio_post_ids: ids, approved_at: null })
    .eq("id", pieceId);
  if (error) return { ok: false, message: error.message };
  await addEvent(supabase, pieceId, "adjustment_requested", text, { from_stage: piece.stage, to_stage: stage });
  refresh();
  if (warnings.length) return { ok: false, message: `Ajuste pedido, mas não consegui cancelar no Zernio — ${warnings.join(" | ")}. Cancele lá antes do horário.` };
  return { ok: true, message: `Ajuste pedido. A peça voltou para ${stage}.` };
}

// ---------------------------------------------------------------- roteiro (plano antes do render)

async function loadScript(supabase: Awaited<ReturnType<typeof db>>, pieceId: string) {
  const { data: piece } = await supabase.from("pieces").select("id, stage, caption, plano, space:spaces(stages)").eq("id", pieceId).maybeSingle();
  const plano = piece ? readPlano(piece.plano) : null;
  if (!piece || !plano) return { error: "Essa peça não tem plano de roteiro." } as const;
  if (piece.stage !== STAGE_SCRIPT) return { error: `A peça já saiu de ${STAGE_SCRIPT} (está em ${piece.stage}).` } as const;
  return { piece, plano, stages: (piece.space as unknown as { stages: string[] } | null)?.stages ?? [] } as const;
}

/** Aprovar roteiro: a peça vai para Produção e o Hermes pode renderizar. */
export async function approveScript(pieceId: string): Promise<ApproveResult> {
  const supabase = await db();
  const r = await loadScript(supabase, pieceId);
  if ("error" in r) return { ok: false, message: r.error! };
  const stage = pickStage(r.stages, STAGE_ADJUST);
  const { error } = await supabase
    .from("pieces")
    // a legenda aprovada no plano vira a legenda da peça, se ela ainda não tinha
    .update({ stage, roteiro_aprovado_em: new Date().toISOString(), adjustment_requested_at: null, ...(r.piece.caption.trim() || !r.plano.legenda ? {} : { caption: r.plano.legenda }) })
    .eq("id", pieceId);
  if (error) return { ok: false, message: error.message };
  await addEvent(supabase, pieceId, "script_approved", "Roteiro aprovado", { to_stage: stage });
  refresh();
  return { ok: true, message: `Roteiro aprovado. A peça foi para ${stage}.` };
}

/** Mudar: volta para o Hermes como ajuste de roteiro (a peça continua em Roteiro). */
export async function requestScriptChange(pieceId: string, note: string): Promise<ApproveResult> {
  const text = note.trim();
  if (!text) return { ok: false, message: "Escreva o que precisa mudar." };
  const supabase = await db();
  const r = await loadScript(supabase, pieceId);
  if ("error" in r) return { ok: false, message: r.error! };
  const { error } = await supabase
    .from("pieces")
    .update({ adjustment_requested_at: new Date().toISOString(), adjustment_note: text.slice(0, 4000), adjustment_source: "roteiro", roteiro_aprovado_em: null })
    .eq("id", pieceId);
  if (error) return { ok: false, message: error.message };
  await addEvent(supabase, pieceId, "script_change_requested", text, {});
  refresh();
  return { ok: true, message: "Mudança pedida. O Hermes vai refazer o roteiro." };
}

/** Edição do gancho e da legenda no card do plano, antes de aprovar. O texto antigo fica no histórico. */
export async function saveScriptText(pieceId: string, gancho: string, legenda: string): Promise<ApproveResult> {
  const supabase = await db();
  const r = await loadScript(supabase, pieceId);
  if ("error" in r) return { ok: false, message: r.error! };
  const next = { gancho: gancho.trim().slice(0, 500), legenda: legenda.trim().slice(0, 5000) };
  const before = { gancho: r.plano.gancho, legenda: r.plano.legenda };
  if (next.gancho === before.gancho && next.legenda === before.legenda) return { ok: true, message: "Nada mudou." };
  const { error } = await supabase
    .from("pieces")
    .update({ plano: { ...r.plano, ...next } as never })
    .eq("id", pieceId);
  if (error) return { ok: false, message: error.message };
  const what = [next.gancho !== before.gancho && "gancho", next.legenda !== before.legenda && "legenda"].filter(Boolean).join(" e ");
  await addEvent(supabase, pieceId, "script_edited", `Erick editou ${what} do roteiro`, { antes: before, depois: next });
  refresh();
  return { ok: true, message: "Salvo." };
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
    ...(id ? {} : { material: form.get("material") }),
  };
  const parsed = normalizePieceInput(raw, { partial: false, timezone: space.timezone, stages: space.stages });
  if (!parsed.ok) return { error: parsed.error };
  const value = { ...parsed.value, media: parsed.value.media as never };

  if (id) {
    const { data: before } = await supabase.from("pieces").select("*").eq("id", id).maybeSingle();
    if (!before) return { error: "Peça não encontrada." };
    const next = { ...before, ...value, space_id: space.id } as typeof before;
    // agendada no Zernio: atualiza o post antes de gravar (se o Zernio recusar o payload, nada muda)
    let sync: Awaited<ReturnType<typeof syncScheduledCore>>;
    try {
      sync = await syncScheduledCore(supabase, before, next, space, await zernioKeyFor(space));
    } catch (e) {
      return { error: `Erro inesperado ao atualizar no Zernio: ${(e as Error).message}. Nada foi salvo.` };
    }
    if (sync.status === "block") return { error: sync.message };

    const { error } = await supabase
      .from("pieces")
      .update({ ...value, space_id: space.id })
      .eq("id", id);
    if (error) return { error: error.message };
    await addEvent(supabase, id, "updated", "Editada no painel");
    if (sync.status === "done") for (const e of sync.events) await addEvent(supabase, id, e.kind, e.message, e.data);
    refresh();
    if (sync.status === "done") return sync.ok ? { ok: sync.message } : { error: sync.message };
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
    review_criteria: String(form.get("review_criteria") ?? "").trim() || null,
    review_enabled: form.get("review_enabled") === "on",
    require_script_approval: form.get("require_script_approval") === "on",
    review_min_score: Math.min(10, Math.max(0, Number(String(form.get("review_min_score") ?? "8").replace(",", ".")) || 0)),
    review_max_rounds: Math.min(10, Math.max(1, Math.round(Number(form.get("review_max_rounds") ?? DEFAULT_MAX_ROUNDS)) || DEFAULT_MAX_ROUNDS)),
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
  const { data: novo, error } = await supabase.from("spaces").insert({ ...row, slug, position: count ?? 0 }).select("id").single();
  if (error) return { error: error.code === "23505" ? `Já existe um espaço com o endereço "${slug}".` : error.message };
  // o espaço novo vira o ativo: o onboarding e o que vier depois já caem nele
  (await cookies()).set(ESPACO_COOKIE, novo.id, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 365 });
  // onboarding: criar → Marca → Integrações → Pronto para produzir
  redirect(`/espacos/${slug}?aba=marca`);
}

// ---------------------------------------------------------------- pedidos

export async function createRequest(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await db();
  const { data: space } = await supabase
    .from("spaces")
    .select("id, timezone")
    .eq("id", String(form.get("space_id") ?? ""))
    .maybeSingle();
  if (!space) return { error: "Escolha um espaço." };
  const parsed = normalizeRequestInput(
    {
      tipo: form.get("tipo"),
      titulo: form.get("titulo"),
      briefing: form.get("briefing"),
      links: String(form.get("links") ?? ""),
      anexos: String(form.get("anexos") ?? ""),
      horario_desejado: form.get("horario_desejado"),
      urgente: form.get("urgente"),
    },
    space.timezone,
  );
  if (!parsed.ok) return { error: parsed.error };
  const { data, error } = await supabase
    .from("requests")
    .insert({ ...parsed.value, workspace_id: space.id })
    .select("id")
    .single();
  if (error) return { error: error.message };
  // pedido vindo de uma ideia do Radar: nova ou descartada passa a apontar para ele; a que já virou pedido mantém o primeiro
  const ideia = String(form.get("ideia_id") ?? "");
  if (/^[0-9a-f-]{36}$/i.test(ideia))
    await supabase.from("radar_ideas").update({ status: "virou_pedido", request_id: data.id, motivo_descarte: null }).eq("id", ideia).in("status", ["nova", "descartada"]);
  redirect(`/pedidos/${data.id}`);
}

export async function descartarIdeia(ideiaId: string, motivo: string): Promise<ApproveResult> {
  const m = motivo.trim().slice(0, 300);
  if (!m) return { ok: false, message: "Escreva o motivo." };
  const supabase = await db();
  const { data, error } = await supabase.from("radar_ideas").update({ status: "descartada", motivo_descarte: m }).eq("id", ideiaId).eq("status", "nova").select("id");
  if (error) return { ok: false, message: error.message };
  if (!data.length) return { ok: false, message: "Essa ideia já foi tratada." };
  refresh();
  return { ok: true, message: "Descartada." };
}

export async function replyRequest(requestId: string, texto: string): Promise<ApproveResult> {
  const text = texto.trim();
  if (!text) return { ok: false, message: "Escreva a resposta." };
  const supabase = await db();
  const { data: req } = await supabase.from("requests").select("id, status").eq("id", requestId).maybeSingle();
  if (!req) return { ok: false, message: "Pedido não encontrado." };
  const { error } = await supabase.from("request_messages").insert({ request_id: requestId, autor: "erick", texto: text.slice(0, 20000) });
  if (error) return { ok: false, message: error.message };
  const next = statusAfterErickReply(req.status);
  if (next) await supabase.from("requests").update({ status: next }).eq("id", requestId);
  refresh();
  return { ok: true, message: next ? "Respondido. O pedido voltou para Em produção." : "Respondido." };
}

export async function setRequestStatus(requestId: string, form: FormData) {
  const status = form.get("status");
  if (!isStatus(status)) return;
  const supabase = await db();
  await supabase.from("requests").update({ status }).eq("id", requestId);
  refresh();
}

/** Exclui a peça em qualquer etapa. Agendada e não publicada: cancela no Zernio antes (se não der, não apaga). */
export async function deletePiece(pieceId: string): Promise<ApproveResult> {
  if (!/^[0-9a-f-]{36}$/i.test(pieceId)) return { ok: false, message: "Peça inválida." };
  const supabase = await db();
  const r = await deletePiecesCore(supabase, [pieceId], zernioKeys());
  refresh();
  if (r.errors.length) return { ok: false, message: r.errors.join(" · ") };
  if (!r.deleted.length) return { ok: false, message: "Essa peça já tinha sido excluída." };
  return { ok: true, message: "Peça excluída." };
}

/**
 * Exclui o pedido em qualquer status (a conversa vai junto). comPecas: apaga também as peças dele, cancelando no Zernio o que estiver agendado.
 * Ideia do Radar que tinha virado este pedido volta para nova.
 */
export async function deleteRequest(requestId: string, comPecas = false): Promise<ApproveResult> {
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return { ok: false, message: "Pedido inválido." };
  const supabase = await db();
  const { data: req } = await supabase.from("requests").select("id, piece_ids").eq("id", requestId).maybeSingle();
  if (!req) return { ok: false, message: "Esse pedido já tinha sido excluído." };
  let erros: string[] = [];
  if (comPecas && req.piece_ids.length) erros = (await deletePiecesCore(supabase, req.piece_ids, zernioKeys())).errors;
  await supabase.from("radar_ideas").update({ status: "nova", request_id: null }).eq("request_id", requestId).eq("status", "virou_pedido");
  const { error } = await supabase.from("requests").delete().eq("id", requestId);
  refresh();
  if (error) return { ok: false, message: error.message };
  if (erros.length) return { ok: false, message: `Pedido excluído, mas algumas peças ficaram: ${erros.join(" · ")}` };
  return { ok: true, message: "Pedido excluído." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** "Revisar de novo": devolve a peça para Revisão; o Hermes revisa e manda o parecer. */
export async function requestReview(pieceId: string): Promise<ApproveResult> {
  const supabase = await db();
  const { data: piece } = await supabase.from("pieces").select("zernio_post_ids, space:spaces(stages, review_enabled)").eq("id", pieceId).maybeSingle();
  if (!piece) return { ok: false, message: "Peça não encontrada." };
  const space = piece.space as unknown as { stages: string[]; review_enabled: boolean };
  if (!space.review_enabled) return { ok: false, message: "Revisor desligado neste espaço (Espaços)." };
  if (Object.keys(zernioIds(piece.zernio_post_ids)).length) return { ok: false, message: "Peça já está no Zernio; cancele o agendamento antes." };
  await sendBackToReview(supabase, pieceId, space.stages);
  refresh();
  return { ok: true, message: "Devolvida para Revisão. O Hermes manda o novo parecer." };
}

/** Mensagem do Erick no chat. Espaço: o da peça/pedido, senão o escolhido, senão o primeiro. */
export async function sendChat(input: { texto: string; piece_id?: string | null; request_id?: string | null; anexos?: string[]; space_id?: string | null }): Promise<ApproveResult> {
  const parsed = parseChatInput(input);
  if (!parsed.ok) return { ok: false, message: parsed.error === "texto é obrigatório" ? "Escreva a mensagem." : parsed.error };
  const supabase = await db();
  const { piece_id, request_id } = parsed.value;
  const [piece, request] = await Promise.all([
    piece_id ? supabase.from("pieces").select("space_id").eq("id", piece_id).maybeSingle() : null,
    request_id ? supabase.from("requests").select("workspace_id").eq("id", request_id).maybeSingle() : null,
  ]);
  let workspace_id = piece?.data?.space_id ?? request?.data?.workspace_id ?? input.space_id ?? null;
  if (!workspace_id) {
    const { data } = await supabase.from("spaces").select("id").order("position").order("created_at").limit(1).maybeSingle();
    workspace_id = data?.id ?? null;
  }
  if (!workspace_id) return { ok: false, message: "Crie um espaço primeiro." };
  const { error } = await supabase.from("chat_messages").insert({ ...parsed.value, workspace_id, autor: "erick" });
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: "Enviado." };
}

/** Abriu o chat: respostas do Hermes deixam de contar no badge. */
export async function markChatRead() {
  const supabase = await db();
  await supabase.from("chat_messages").update({ lida_pelo_erick: true }).eq("autor", "hermes").eq("lida_pelo_erick", false);
  refresh();
}
