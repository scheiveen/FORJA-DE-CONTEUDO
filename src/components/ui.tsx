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

export function CardSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="space-y-4 px-4 py-4" aria-busy>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="w-full animate-pulse rounded-2xl border border-stone-800 bg-stone-900 p-3">
          <div className="mb-3 h-4 w-1/3 rounded bg-stone-800" />
          <div className="aspect-[4/5] w-full rounded-xl bg-stone-800" />
          <div className="mt-3 h-4 w-2/3 rounded bg-stone-800" />
        </div>
      ))}
    </div>
  );
}

export const inputCls = "w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:border-orange-500 focus:outline-none";
export const labelCls = "mb-1 block text-xs font-medium uppercase tracking-wide text-stone-400";
export const btnPrimary = "rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-stone-950 active:bg-orange-600 disabled:opacity-50";
export const btnGhost = "rounded-xl border border-stone-700 px-4 py-3 text-sm font-semibold text-stone-200 active:bg-stone-800 disabled:opacity-50";
