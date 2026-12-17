"use client";

import { ErroTela } from "@/components/erro-tela";

// Substitui o layout raiz quando ele quebra: precisa de <html> e <body> próprios.
export default function GlobalError({ error }: { error: unknown }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0 }}>
        <ErroTela error={error} />
      </body>
    </html>
  );
}
