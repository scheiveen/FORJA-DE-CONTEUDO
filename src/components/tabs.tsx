"use client";

import { useState } from "react";

/** Abas simples: o conteúdo vem pronto do servidor, só troca o que aparece. */
export function Tabs({ tabs, label }: { tabs: { id: string; label: string; content: React.ReactNode }[]; label: string }) {
  const [on, setOn] = useState(tabs[0]?.id);
  return (
    <div>
      <div role="tablist" aria-label={label} className="mb-3 flex gap-1 rounded-full border border-stone-800 bg-stone-900 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={on === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setOn(t.id)}
            className={`min-h-10 flex-1 rounded-full px-3 text-sm font-semibold ${on === t.id ? "bg-accent-500/20 text-white" : "text-stone-400"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={on !== t.id}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
