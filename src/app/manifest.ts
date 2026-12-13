import type { MetadataRoute } from "next";

// PWA: instalável no Android/desktop e na Tela de Início do iPhone (o que libera as notificações no iOS).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "FORJA",
    short_name: "FORJA",
    description: "Painel da máquina de conteúdo",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0b0c",
    theme_color: "#0b0b0c",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Fila", url: "/" },
      { name: "Novo pedido", url: "/pedidos/novo" },
      { name: "Hermes", url: "/hermes" },
    ],
  };
}
