"use client";

import { useState, useTransition } from "react";
import { salvarLogo } from "@/app/(app)/espacos/actions";
import { uploadToStorage } from "@/lib/upload";
import { btnGhost } from "./ui";

const MAX = 1024 * 1024;

/** Avatar do espaço: a logo, ou a inicial do nome. */
export function EspacoAvatar({ name, logo, size = 32 }: { name: string; logo: string | null; size?: number }) {
  return logo ? (
    // eslint-disable-next-line @next/next/no-img-element -- signed URL do Storage, muda a cada hora
    <img src={logo} alt="" width={size} height={size} className="shrink-0 rounded-full bg-white object-cover" style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full bg-white/10 font-bold" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** Enviar ou remover a logo (PNG, JPG ou WebP até 1 MB). */
export function LogoEspaco({ spaceId, slug, name, logo }: { spaceId: string; slug: string; name: string; logo: string | null }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const enviar = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setMsg({ ok: false, text: "Use PNG, JPG ou WebP." });
    if (file.size > MAX) return setMsg({ ok: false, text: "A logo precisa ter até 1 MB." });
    start(async () => {
      const up = await uploadToStorage(file, `${slug}/logo`);
      if (!up.ok) return setMsg({ ok: false, text: up.error });
      const r = await salvarLogo(spaceId, up.ref);
      setMsg({ ok: r.ok, text: r.message });
    });
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <EspacoAvatar name={name} logo={logo} size={56} />
      <label className={`${btnGhost} cursor-pointer`}>
        {pending ? "Enviando…" : logo ? "Trocar logo" : "Enviar logo"}
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={pending} onChange={(e) => enviar(e.target.files?.[0])} />
      </label>
      {logo && (
        <button type="button" className="min-h-11 text-sm text-stone-400 underline underline-offset-4" disabled={pending} onClick={() => start(async () => { const r = await salvarLogo(spaceId, null); setMsg({ ok: r.ok, text: r.message }); })}>
          Remover
        </button>
      )}
      {msg && <p role="status" className={`w-full text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>}
    </div>
  );
}
