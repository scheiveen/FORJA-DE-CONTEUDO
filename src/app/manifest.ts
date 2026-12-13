import type { MetadataRoute } from "next";

// Instalável na Tela de Início: no iPhone é o que libera as notificações.
export default function manifest(): MetadataRoute.Manifest {
  return { name: "FORJA", short_name: "FORJA", start_url: "/", display: "standalone", background_color: "#0b0b0c", theme_color: "#0b0b0c", lang: "pt-BR" };
}
