"use client";

import { ErroTela } from "@/components/erro-tela";

export default function Error({ error }: { error: unknown }) {
  return <ErroTela error={error} />;
}
