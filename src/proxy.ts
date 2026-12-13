import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAllowedEmail } from "@/lib/allowlist";

// Rotas sem sessão. /api/hermes e /api/cron têm autenticação própria (token Bearer).
const PUBLIC_PATHS = ["/login", "/auth/", "/api/hermes/", "/api/cron/", "/sw.js", "/manifest.webmanifest"];

// Renova a sessão do Supabase e só deixa passar o e-mail da allowlist.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  if (pathname.startsWith("/api/")) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email;
  if (isPublic) return response;
  if (!data?.claims) return NextResponse.redirect(new URL("/login", request.url));
  if (!isAllowedEmail(email)) {
    await supabase.auth.signOut();
    const out = NextResponse.redirect(new URL("/login?erro=acesso", request.url));
    response.cookies.getAll().forEach((c) => out.cookies.set(c));
    return out;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
