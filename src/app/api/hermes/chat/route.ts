import { makeSigner } from "@/lib/data";
import { parseChatInput } from "@/lib/chat";
import { bad, hermesRoute, readJson } from "@/lib/hermes-api";
import { inferMediaType, isStorageRef, parseMedia, storagePath } from "@/lib/media";

const TTL = 6 * 3600;

// GET /api/hermes/chat?nao_lidas=true&space=rush — mensagens (do Erick, se nao_lidas) com o contexto da peça/pedido e mídias assinadas (6h)
export const GET = hermesRoute(async (req, { db }) => {
  const url = new URL(req.url);
  let q = db.from("chat_messages").select("*, space:spaces!inner(slug, name)").order("created_at", { ascending: true }).limit(200);
  if (url.searchParams.get("nao_lidas") === "true") q = q.eq("autor", "erick").eq("lida_pelo_hermes", false);
  const slug = url.searchParams.get("space");
  if (slug) q = q.eq("space.slug", slug);
  const { data, error } = await q;
  if (error) return bad(error.message, 500);

  const pieceIds = [...new Set(data.map((m) => m.piece_id).filter((v): v is string => !!v))];
  const requestIds = [...new Set(data.map((m) => m.request_id).filter((v): v is string => !!v))];
  const [{ data: pieces }, { data: requests }] = await Promise.all([
    pieceIds.length ? db.from("pieces").select("id, codigo, title, stage, format, caption, media, scheduled_at").in("id", pieceIds) : Promise.resolve({ data: [] }),
    requestIds.length ? db.from("requests").select("id, titulo, tipo, status, briefing, links").in("id", requestIds) : Promise.resolve({ data: [] }),
  ]);
  const sign = await makeSigner(db, [...data.flatMap((m) => m.anexos), ...(pieces ?? []).flatMap((p) => parseMedia(p.media).map((m) => m.url))], TTL);
  const link = async (u: string) => (isStorageRef(u) ? await sign(storagePath(u)) : u);
  const pieceById = new Map(
    await Promise.all(
      (pieces ?? []).map(
        async ({ media, ...p }) =>
          [p.id, { ...p, media: await Promise.all(parseMedia(media).map(async (m) => ({ ref: m.url, type: m.type ?? inferMediaType(m.url), url: await link(m.url) }))) }] as const,
      ),
    ),
  );
  const requestById = new Map((requests ?? []).map((r) => [r.id, r]));

  const messages = await Promise.all(
    data.map(async ({ space, ...m }) => ({
      ...m,
      space: space as unknown as { slug: string; name: string },
      anexos_urls: await Promise.all(m.anexos.map(link)),
      piece: m.piece_id ? (pieceById.get(m.piece_id) ?? null) : null,
      request: m.request_id ? (requestById.get(m.request_id) ?? null) : null,
    })),
  );
  return Response.json({ messages });
});

// POST /api/hermes/chat {texto, piece_id?, request_id?, workspace?, anexos?} — resposta do Hermes.
// Espaço: workspace (slug) → o da peça/pedido → o primeiro espaço.
export const POST = hermesRoute(async (req, { db }) => {
  const body = await readJson(req);
  if (!body) return bad("JSON inválido");
  const parsed = parseChatInput(body);
  if (!parsed.ok) return bad(parsed.error);
  const { piece_id, request_id } = parsed.value;

  let workspace_id: string | null = null;
  if (piece_id) {
    const { data } = await db.from("pieces").select("space_id").eq("id", piece_id).maybeSingle();
    if (!data) return bad("Peça não encontrada", 404);
    workspace_id = data.space_id;
  }
  if (request_id) {
    const { data } = await db.from("requests").select("workspace_id").eq("id", request_id).maybeSingle();
    if (!data) return bad("Pedido não encontrado", 404);
    workspace_id ??= data.workspace_id;
  }
  if (typeof body.workspace === "string" && body.workspace) {
    const { data } = await db.from("spaces").select("id").eq("slug", body.workspace).maybeSingle();
    if (!data) return bad(`Espaço "${body.workspace}" não existe`, 404);
    workspace_id = data.id;
  }
  if (!workspace_id) {
    const { data } = await db.from("spaces").select("id").order("position").order("created_at").limit(1).maybeSingle();
    if (!data) return bad("Nenhum espaço cadastrado", 409);
    workspace_id = data.id;
  }

  const { data, error } = await db
    .from("chat_messages")
    .insert({ ...parsed.value, workspace_id, autor: "hermes" })
    .select("*")
    .single();
  if (error) return bad(error.message, 500);
  return Response.json({ message: data }, { status: 201 });
});
