import Link from "next/link";

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-stone-800 bg-stone-950/95 px-4 py-3 backdrop-blur">
      <h1 className="truncate text-lg font-semibold">
        <span className="text-orange-500">FORJA</span> · {title}
      </h1>
      {children}
    </header>
  );
}

export function Chip({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${on ? "border-orange-500 bg-orange-500/15 text-orange-300" : "border-stone-700 text-stone-300"}`}
    >
      {children}
    </Link>
  );
}

export function Badge({ children, tone = "stone" }: { children: React.ReactNode; tone?: "stone" | "orange" | "green" | "red" | "sky" }) {
  const cls = {
    stone: "bg-stone-800 text-stone-300",
    orange: "bg-orange-500/15 text-orange-300",
    green: "bg-emerald-500/15 text-emerald-300",
    red: "bg-red-500/15 text-red-300",
    sky: "bg-sky-500/15 text-sky-300",
  }[tone];
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ${cls}`}>{children}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-stone-800 px-4 py-10 text-center text-sm text-stone-400">{children}</p>;
}

/** Grade de cards da Fila: 1 coluna no celular, 2 no tablet, 3 no desktop largo. */
export const cardGrid = "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3";

function SkeletonCard() {
  return (
    <div className="w-full animate-pulse rounded-2xl border border-stone-800 bg-stone-900 p-3">
      <div className="mb-3 h-4 w-1/3 rounded bg-stone-800" />
      <div className="mx-auto aspect-[9/16] w-full max-w-[39.375vh] rounded-xl bg-stone-800" />
      <div className="mt-3 h-4 w-2/3 rounded bg-stone-800" />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="h-11 rounded-xl bg-stone-800" />
        <div className="h-11 rounded-xl bg-stone-800" />
      </div>
    </div>
  );
}

/** Mesma grade da Fila. */
export function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3 px-4 py-3" aria-busy>
      <div className="h-9 w-2/3 animate-pulse rounded-full bg-stone-900" />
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
            <div className="h-3 w-20 rounded bg-stone-900" />
            <div className="h-10 rounded-lg bg-stone-900" />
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
      <div className="h-9 w-1/2 animate-pulse rounded-full bg-stone-900" />
      <div className={grid ? "grid grid-cols-1 gap-3 md:grid-cols-2" : "space-y-2"}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-2xl border border-stone-800 bg-stone-900" />
        ))}
      </div>
    </div>
  );
}

export const inputCls = "w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:border-orange-500 focus:outline-none";
export const labelCls = "mb-1 block text-xs font-medium uppercase tracking-wide text-stone-400";
export const btnPrimary = "min-h-11 rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-stone-950 active:bg-orange-600 disabled:opacity-50";
export const btnGhost = "min-h-11 rounded-xl border border-stone-700 px-4 py-3 text-sm font-semibold text-stone-200 active:bg-stone-800 disabled:opacity-50";
