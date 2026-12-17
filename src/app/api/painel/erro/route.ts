import { createClient } from "@/lib/supabase/server";

// POST /api/painel/erro — a tela de erro do painel registra aqui o erro do navegador, para aparecer nos logs da Vercel.
export async function POST(req: Request) {
  const db = await createClient();
  const { data: auth } = await db.auth.getClaims();
  if (!auth?.claims) return new Response(null, { status: 401 });
  const raw = (await req.text()).slice(0, 8000);
  console.error("[painel:erro-cliente]", raw, req.headers.get("user-agent") ?? "");
  return new Response(null, { status: 204 });
}
