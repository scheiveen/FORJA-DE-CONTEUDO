"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const P = { strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", fill: "none", stroke: "currentColor" } as const;
export const ICONS: Record<string, React.ReactNode> = {
  hoje: (
    <g {...P}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
    </g>
  ),
  fila: <path {...P} d="M4 6h16M4 12h16M4 18h10" />,
  pedidos: (
    <g {...P}>
      <path d="M4 13l2.5-8h11L20 13v6H4v-6z" />
      <path d="M4 13h5l1 2h4l1-2h5" />
    </g>
  ),
  semana: (
    <g {...P}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </g>
  ),
  ajustes: (
    <g {...P}>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </g>
  ),
  pecas: (
    <g {...P}>
      <path d="M12 4l8 4-8 4-8-4 8-4z" />
      <path d="M4 12l8 4 8-4M4 16l8 4 8-4" />
    </g>
  ),
  hermes: <path {...P} d="M5 18.5V7a2 2 0 012-2h10a2 2 0 012 2v7a2 2 0 01-2 2H8.5L5 18.5zM9 10h6M9 13h4" />,
  resultados: <path {...P} d="M5 20V10M12 20V4M19 20v-7" />,
  radar: (
    <g {...P}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 12l5-5" />
    </g>
  ),
  alertas: (
    <g {...P}>
      <path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15L6 16z" />
      <path d="M10 20.5a2 2 0 004 0" />
    </g>
  ),
  espacos: (
    <g {...P}>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </g>
  ),
  mais: (
    <g fill="currentColor">
      <circle cx="5" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="19" cy="12" r="1.7" />
    </g>
  ),
};

export function NavIcon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      {ICONS[name]}
    </svg>
  );
}

export const NAV_ITEMS = [
  { href: "/", label: "Hoje", icon: "hoje" },
  { href: "/pedidos", label: "Pedidos", icon: "pedidos" },
  { href: "/radar", label: "Radar", icon: "radar" },
  { href: "/hermes", label: "Hermes", icon: "hermes" },
  { href: "/fila", label: "Fila", icon: "fila" },
  { href: "/semana", label: "Semana", icon: "semana" },
  { href: "/ajustes", label: "Ajustes", icon: "ajustes" },
  { href: "/pecas", label: "Peças", icon: "pecas" },
  { href: "/resultados", label: "Resultados", icon: "resultados" },
  { href: "/alertas", label: "Alertas", icon: "alertas" },
  { href: "/espacos", label: "Espaços", icon: "espacos" },
];
/** Barra lateral: grupos na ordem do design (sem título = início). */
export const NAV_GROUPS = [
  { label: "", items: ["/", "/fila", "/semana"] },
  { label: "PRODUÇÃO", items: ["/pedidos", "/ajustes", "/pecas"] },
  { label: "INTELIGÊNCIA", items: ["/radar", "/hermes", "/resultados"] },
  { label: "CONTA", items: ["/alertas", "/espacos"] },
];

/** No celular: 4 itens + "Mais" com o resto. */
const MOBILE = ["/", "/pedidos", "/radar", "/hermes"];
export const MORE_ITEMS = NAV_ITEMS.filter((it) => !MOBILE.includes(it.href));

export type NavBadges = Record<string, number>;

/** Contagem no menu: amarelo para aprovar, azul para respostas do Hermes, vermelho para alertas, neutro para o resto. */
export function NavBadge({ n, href, side = false }: { n: number | undefined; href?: string; side?: boolean }) {
  if (!n) return null;
  const tone =
    href === "/alertas"
      ? "bg-[#B42318] text-white"
      : href === "/"
        ? "bg-[#FFD33F] text-[#0B0B0C]"
        : href === "/hermes" || !side
          ? "bg-gradient-to-b from-accent-500 to-accent-600 text-white"
          : "bg-white/[0.14] text-stone-100";
  const size = side ? "h-5 min-w-[22px] px-1.5 text-xs" : "h-[18px] min-w-[18px] px-1.5 text-[11px]";
  return (
    <span
      className={`flex items-center justify-center rounded-full font-bold ${size} ${tone}`}
      aria-label={href === "/alertas" ? `${n} alerta(s) aberto(s)` : href === "/hermes" ? `${n} resposta(s) nova(s) do Hermes` : href === "/radar" ? `${n} ideia(s) nova(s) no Radar` : href === "/" ? `${n} para aprovar` : `${n} aguardando você`}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function isActive(href: string, path: string | null) {
  return path !== null && (href === "/" ? path === "/" : path.startsWith(href));
}

function Nav({ active, badges = {} }: { active: string | null; badges?: NavBadges }) {
  const items = [...NAV_ITEMS.filter((it) => MOBILE.includes(it.href)), { href: "/mais", label: "Mais", icon: "mais" }];
  const moreOn = active === "/mais" || MORE_ITEMS.some((it) => isActive(it.href, active));
  const alerts = MORE_ITEMS.reduce((n, it) => n + (badges[it.href] ?? 0), 0);
  return (
    <nav aria-label="Navegação principal" className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-20 lg:hidden">
      <ul className="mx-auto grid h-[68px] max-w-xl grid-cols-5 rounded-full border border-white/12 bg-[rgba(24,24,28,0.55)] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_14px_36px_rgba(0,0,0,0.45)] backdrop-blur-[28px] backdrop-saturate-[180%]">
        {items.map((it) => {
          const on = it.href === "/mais" ? moreOn : isActive(it.href, active);
          return (
            <li key={it.href} className="min-w-0">
              <Link
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={`relative flex h-full flex-col items-center justify-center gap-1 rounded-full text-[11px] font-semibold ${on ? "bg-accent-500/20 text-white" : "text-stone-400"}`}
              >
                <NavIcon name={it.icon} size={24} />
                <span className="max-w-full truncate px-1">{it.label}</span>
                {it.href === "/mais" ? (
                  alerts > 0 && <span aria-label={`${alerts} pendência(s) em Mais`} className="absolute left-[calc(50%+8px)] top-2 size-[9px] rounded-full border-2 border-[#111113] bg-[#F04848]" />
                ) : (
                  <span className="absolute left-[calc(50%+6px)] top-1">
                    <NavBadge n={badges[it.href]} href={it.href} />
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function BottomNav({ badges }: { badges?: NavBadges }) {
  return <Nav active={usePathname()} badges={badges} />;
}

export function BottomNavStatic() {
  return <Nav active={null} />;
}
