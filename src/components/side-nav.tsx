"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { NotificacoesBotao } from "./tempo-real";
import { isActive, NAV_ITEMS, NavBadge, NavIcon, type NavBadges } from "./bottom-nav";

type SpaceLite = { slug: string; name: string };

function Side({ path, space, badges = {} }: { path: string | null; space: string | null; badges?: NavBadges }) {
  return (
    <aside className="glass fixed inset-y-3 left-3 z-20 hidden w-[232px] flex-col gap-5 !rounded-3xl px-3 py-5 lg:flex">
      <Link href="/" className="flex h-8 items-center gap-2.5 px-2">
        <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-gradient-to-b from-accent-500 to-accent-600 text-[15px] font-bold text-white">
          F
        </span>
        <span className="text-[15px] font-bold tracking-[0.14em]">FORJA</span>
      </Link>
      <div className="space-y-1.5">
        <p className="px-2 text-[11px] font-semibold tracking-[0.08em] text-stone-400">ESPAÇO</p>
        <Link href="/espacos" className="flex h-12 items-center gap-2.5 rounded-full border border-stone-800 bg-stone-900 pl-2 pr-3 text-sm font-semibold">
          <span aria-hidden className="flex size-[30px] items-center justify-center rounded-[10px] bg-white/10 text-[13px] font-bold">
            {(space ?? "…").charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate">{space ?? "…"}</span>
        </Link>
      </div>
      <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((it) => {
            const on = isActive(it.href, path);
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex h-10 items-center gap-3 rounded-full px-3 text-sm font-medium ${on ? "bg-accent-500/20 text-white" : "text-stone-300 hover:bg-white/5"}`}
                >
                  <span className={on ? "text-accent-300" : "text-stone-400"}>
                    <NavIcon name={it.icon} />
                  </span>
                  <span className="flex-1">{it.label}</span>
                  <NavBadge n={badges[it.href]} href={it.href} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <NotificacoesBotao className="mx-1" />
    </aside>
  );
}

/** Barra lateral do desktop (≥ 1024px). Espaço ativo = ?espaco= da página, ou o único espaço, ou "Todos". */
export function SideNav({ spaces, badges }: { spaces: SpaceLite[]; badges?: NavBadges }) {
  const path = usePathname();
  const slug = useSearchParams().get("espaco");
  const space = spaces.find((s) => s.slug === slug)?.name ?? (spaces.length === 1 ? spaces[0].name : "Todos os espaços");
  return <Side path={path} space={space} badges={badges} />;
}

export function SideNavStatic() {
  return <Side path={null} space={null} />;
}
