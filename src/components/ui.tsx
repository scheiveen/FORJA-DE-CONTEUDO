import { LogoMark } from "./logo";
import Link from "next/link";

/** Título da tela: grande, com uma linha de contexto embaixo e ações à direita. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 px-4 pb-2 pt-4 lg:pb-3 lg:pt-6">
      <div className="min-w-0">
        <h1 className="flex min-w-0 items-center gap-2.5 text-2xl font-semibold leading-tight lg:text-[32px]">
          <LogoMark size={28} className="lg:hidden" />
          <span className="truncate">{title}</span>
        </h1>
        {subtitle && <p className="mt-1.5 text-sm text-stone-400 lg:text-[15px]">{subtitle}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** Título de seção: pequeno, em caixa alta. */
export function SectionTitle({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`text-xs font-semibold uppercase tracking-[0.06em] text-stone-400 ${className}`}>{children}</h2>;
}

export function Chip({ href, on, children, n }: { href: string; on: boolean; children: React.ReactNode; n?: number }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium backdrop-blur-xl lg:min-h-9 ${on ? "border-white/20 bg-white/[0.12] text-white" : "border-white/10 bg-white/5 text-stone-300 hover:bg-white/[0.08]"}`}
    >
      {children}
      {!!n && <span className="tabular rounded-full bg-white/[0.14] px-1.5 text-xs font-bold text-stone-100">{n}</span>}
    </Link>
  );
}

/** Tabela do desktop: vidro, cabeçalho pequeno em caixa alta, linhas com divisória. */
export const tableCls = "w-full table-fixed border-collapse text-left text-sm"; // larguras vão no <th> do cabeçalho
export const thCls = "px-4 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-stone-400";
export const tdCls = "border-t border-white/[0.07] px-4 py-3 align-middle";

/** Selo: pílula de status. Amarelo (orange) só para prazo e atenção. */
export function Badge({ children, tone = "stone" }: { children: React.ReactNode; tone?: "stone" | "orange" | "green" | "red" | "sky" }) {
  const cls = {
    stone: "bg-white/10 text-stone-200",
    orange: "bg-[#FFD33F]/15 text-[#FFD33F]",
    green: "bg-[#22C55E]/15 text-[#4ADE80]",
    red: "bg-[#F04848]/15 text-[#FF8A8A]",
    sky: "bg-accent-500/20 text-[#9DB7FF]",
  }[tone];
  return <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold ${cls}`}>{children}</span>;
}

/** Cor de cada etapa (chip quadrado com ponto). */
export const STAGE_COLOR: Record<string, [string, string]> = {
  Pauta: ["#A1A1AA", "rgba(161,161,170,0.12)"],
  Roteiro: ["#B9A3FF", "rgba(167,139,250,0.14)"],
  Revisão: ["#22D3EE", "rgba(34,211,238,0.12)"],
  Produção: ["#FB923C", "rgba(251,146,60,0.13)"],
  "Aguardando aprovação": ["#FFD33F", "rgba(255,211,63,0.13)"],
  Aprovado: ["#5EEAD4", "rgba(45,212,191,0.13)"],
  Agendado: ["#8FB0FF", "rgba(46,107,255,0.18)"],
  Publicado: ["#4ADE80", "rgba(34,197,94,0.12)"],
};

export function StageChip({ stage }: { stage: string }) {
  const [c, bg] = STAGE_COLOR[stage] ?? STAGE_COLOR.Pauta;
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-[7px] px-2 text-xs font-semibold" style={{ color: c, background: bg }}>
      <span aria-hidden className="size-[7px] rounded-[2px]" style={{ background: c }} />
      {stage}
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[22px] border border-dashed border-white/15 bg-white/[0.03] px-4 py-10 text-center text-sm text-stone-400">{children}</p>;
}

/** Grade de cards da Fila: 1 coluna no celular, 2 no tablet, 3 no desktop largo. */
export const cardGrid = "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3";

function SkeletonCard() {
  return (
    <div className="w-full animate-pulse glass p-3">
      <div className="mb-3 h-4 w-1/3 rounded bg-white/10" />
      <div className="mx-auto aspect-[9/16] w-full max-w-[39.375vh] rounded-[14px] bg-white/10" />
      <div className="mt-3 h-4 w-2/3 rounded bg-white/10" />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="h-11 rounded-[14px] bg-white/10" />
        <div className="h-11 rounded-[14px] bg-white/10" />
      </div>
    </div>
  );
}

/** Mesma grade da Fila. */
export function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3 px-4 py-3" aria-busy>
      <div className="h-9 w-2/3 animate-pulse rounded-full bg-white/[0.06]" />
      <div className={cardGrid}>
        {Array.from({ length: count }, (_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    </div>
  );
}

/** Peça: preview à esquerda e formulário à direita a partir do tablet. */
export function PieceSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 px-4 py-4 md:grid-cols-2" aria-busy>
      <SkeletonCard />
      <div className="animate-pulse space-y-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="space-y-1.5">
            <div className="h-3 w-20 rounded bg-white/[0.06]" />
            <div className="h-11 rounded-2xl bg-white/[0.06]" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Listas (Peças, Ajustes, Espaços, Resultados): linhas no lugar dos itens. */
export function ListSkeleton({ rows = 4, grid = false }: { rows?: number; grid?: boolean }) {
  return (
    <div className="space-y-3 px-4 py-3" aria-busy>
      <div className="h-9 w-1/2 animate-pulse rounded-full bg-white/[0.06]" />
      <div className={grid ? "grid grid-cols-1 gap-3 md:grid-cols-2" : "space-y-2"}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="h-20 animate-pulse glass" />
        ))}
      </div>
    </div>
  );
}

export const inputCls = "w-full rounded-2xl border border-stone-800 bg-stone-900 px-4 py-2.5 text-stone-100 backdrop-blur-xl placeholder:text-stone-500 focus:border-accent-500 focus:outline-none";
export const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-stone-400";
// mobile 48 px, desktop 44 px; primário = 1 por bloco
export const btnPrimary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-accent-500 to-accent-600 px-5 text-[15px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_24px_rgba(46,107,255,0.32)] active:brightness-95 disabled:bg-none disabled:bg-[#1C2340] disabled:text-[#8A93AE] disabled:shadow-none lg:min-h-11";
export const btnGhost =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-stone-700 bg-stone-900 px-5 text-[15px] font-semibold text-stone-100 backdrop-blur-xl active:bg-white/10 disabled:opacity-50 lg:min-h-11";
/** Botão primário pequeno de cabeçalho (+ Novo). */
export const btnHeader =
  "inline-flex min-h-11 shrink-0 items-center rounded-full bg-gradient-to-b from-accent-500 to-accent-600 px-4 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]";

/** Código do material (RE01, CA01, 3D01…): mesmo visual em todas as telas. */
export function Codigo({ c, className = "" }: { c: string | null | undefined; className?: string }) {
  if (!c) return null;
  return <span className={`mr-1.5 inline-block rounded-md bg-white/10 px-1.5 py-px align-[1px] font-mono text-[0.8em] font-semibold tracking-wide text-stone-100 ${className}`}>{c}</span>;
}
