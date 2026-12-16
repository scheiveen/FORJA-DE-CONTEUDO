"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Select de filtro que troca o parâmetro da URL na hora (sem botão de enviar). */
export function FiltroSelect({ name, label, value, options }: { name: string; label: string; value: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-[13px] text-stone-400">
      {label}
      <select
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(sp.toString());
          if (e.target.value) next.set(name, e.target.value);
          else next.delete(name);
          const q = next.toString();
          router.push(q ? `${path}?${q}` : path);
        }}
        className="h-11 rounded-full border border-white/[0.14] bg-white/5 px-3 !text-sm text-stone-100 lg:h-9"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-[#141417]">
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
