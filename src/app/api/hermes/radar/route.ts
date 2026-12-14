import { bad, hermesRoute, readJson } from "@/lib/hermes-api";
import { parseRadarInput } from "@/lib/radar";

// POST /api/hermes/radar {workspace?, tipo, periodo_inicio, periodo_fim, titulo, resumo_md, destaques[], ideias[]}
// Cria o relatório e as ideias. Espaço: workspace (slug) → o primeiro espaço.
export const POST = hermesRoute(async (req, { db }) => {
  const body = await readJson(req);
  if (!body) return bad("JSON inválido");
  const parsed = parseRadarInput(body);
  if (!parsed.ok) return bad(parsed.error);
  const { workspace, ideias, ...report } = parsed.value;

  const { data: space } = workspace
    ? await db.from("spaces").select("id").eq("slug", workspace).maybeSingle()
    : await db.from("spaces").select("id").order("position").order("created_at").limit(1).maybeSingle();
  if (!space) return workspace ? bad(`Espaço "${workspace}" não existe`, 404) : bad("Nenhum espaço cadastrado", 409);

  const { data: rep, error } = await db
    .from("radar_reports")
    .insert({ ...report, workspace_id: space.id })
    .select("id")
    .single();
  if (error) return bad(error.message, 500);

  let ideiaIds: string[] = [];
  if (ideias.length) {
    const { data, error: e2 } = await db
      .from("radar_ideas")
      .insert(ideias.map((i) => ({ ...i, report_id: rep.id, workspace_id: space.id })))
      .select("id");
    if (e2) {
      // sem ideias o relatório fica pela metade: desfaz só o que esta chamada criou
      await db.from("radar_reports").delete().eq("id", rep.id);
      return bad(e2.message, 500);
    }
    ideiaIds = data.map((d) => d.id);
  }

  return Response.json({ id: rep.id, ideias: ideiaIds, url: `${new URL(req.url).origin}/radar/${rep.id}` }, { status: 201 });
});
