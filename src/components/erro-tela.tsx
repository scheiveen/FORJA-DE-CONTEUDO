"use client";

import { useEffect } from "react";
import { isChunkError, reloadOnce } from "@/lib/erro";

/** Tela de erro do app: mostra a mensagem, manda o erro para o log da Vercel e, se for versão velha em cache, recarrega sozinha. */
export function ErroTela({ error }: { error: unknown }) {
  const e = error instanceof Error ? (error as Error & { digest?: string }) : null;
  const versaoVelha = isChunkError(error);

  useEffect(() => {
    console.error(error);
    const body = JSON.stringify({ url: location.href, message: e?.message ?? String(error), stack: e?.stack, digest: e?.digest });
    navigator.sendBeacon?.("/api/painel/erro", new Blob([body], { type: "application/json" }));
    if (versaoVelha && reloadOnce(sessionStorage)) location.reload();
  }, [error, e, versaoVelha]);

  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "#0b0b0c", color: "#e4e4e7", font: "16px system-ui", textAlign: "center" }}>
      <div style={{ maxWidth: 360, width: "100%" }}>
        <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>{versaoVelha ? "Saiu uma versão nova da FORJA" : "Esta tela não carregou"}</h1>
        <p style={{ color: "#a1a1aa", margin: "0 0 20px", overflowWrap: "anywhere" }}>{versaoVelha ? "Recarregue para usar a versão atual." : (e?.message ?? String(error))}</p>
        <button type="button" onClick={() => location.reload()} style={{ minHeight: 48, padding: "0 24px", border: 0, borderRadius: 999, background: "#2E6BFF", color: "#fff", font: "600 15px system-ui" }}>
          Recarregar
        </button>
        {e?.digest && <p style={{ color: "#71717a", fontSize: 12, marginTop: 16 }}>código {e.digest}</p>}
      </div>
    </div>
  );
}
