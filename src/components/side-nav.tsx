"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/(app)/actions";
import { EspacoSwitcher, type EspacoLite } from "./espaco-switcher";
import { LogoMark } from "./logo";
import { NotificacoesBotao } from "./tempo-real";
import { isActive, NAV_GROUPS, NAV_ITEMS, NavBadge, NavIcon, type NavBadges } from "./bottom-nav";


function Item({ href, path, badges }: { href: string; path: string | null; badges: NavBadges }) {
  const it = NAV_ITEMS.find((i) => i.href === href)!;
  const on = isActive(it.href, path);
  return (
    <li>
      <Link
        href={it.href}
        aria-current={on ? "page" : undefined}
        className={`flex h-10 items-center gap-3 rounded-full px-3 text-sm font-medium ${on ? "bg-white/[0.11] text-white" : "text-[#B4B4BC] hover:bg-white/5"}`}
      >
        <NavIcon name={it.icon} size={18} />
        <span className="flex-1">{it.label}</span>
        <NavBadge n={badges[it.href]} href={it.href} side />
      </Link>
    </li>
  );
}

function Side({ path, espacos, ativo, user, badges = {} }: { path: string | null; espacos?: EspacoLite[]; ativo?: EspacoLite | null; user: string | null; badges?: NavBadges }) {
  return (
    <aside className="fixed inset-y-3 left-3 z-20 hidden w-[260px] flex-col gap-3.5 rounded-3xl border border-white/10 bg-white/5 px-3 pb-3.5 pt-[18px] shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_16px_40px_rgba(0,0,0,0.30)] backdrop-blur-[28px] backdrop-saturate-[170%] lg:flex">
      <Link href="/" className="flex items-center gap-2.5 px-1.5">
        <LogoMark size={30} />
        <span className="text-[15px] font-bold tracking-[0.16em]">FORJA</span>
      </Link>
      {espacos ? <EspacoSwitcher espacos={espacos} ativo={ativo ?? null} /> : <div className="h-11 rounded-full border border-white/12 bg-white/[0.06]" />}
      <nav aria-label="Navegação principal" className="-mx-1 flex-1 space-y-3.5 overflow-y-auto px-1">
        {NAV_GROUPS.map((g) => (
          <div key={g.label || "inicio"}>
            {g.label && <p className="px-3 pb-1 text-[11px] font-semibold tracking-[0.08em] text-[#8A8A93]">{g.label}</p>}
            <ul className="space-y-0.5">
              {g.items.map((href) => (
                <Item key={href} href={href} path={path} badges={badges} />
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-2.5 border-t border-white/[0.08] pt-3">
        <NotificacoesBotao compact className="px-1.5" />
        <div className="flex items-center gap-2.5 pl-1.5">
          <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-white/10 text-[13px] font-bold">
            {(user ?? "…").charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{user ?? "…"}</span>
          <form action={signOut}>
            <button aria-label="Sair" className="flex size-9 items-center justify-center rounded-full text-stone-400 hover:bg-white/5 hover:text-stone-100">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}

/** Barra lateral do desktop (≥ 1024px). O seletor abaixo da logo define o espaço ativo de todo o app. */
export function SideNav({ espacos, ativo, badges, user }: { espacos: EspacoLite[]; ativo: EspacoLite | null; badges?: NavBadges; user: string | null }) {
  const path = usePathname();
  return <Side path={path} espacos={espacos} ativo={ativo} badges={badges} user={user} />;
}

export function SideNavStatic() {
  return <Side path={null} user={null} />;
}
