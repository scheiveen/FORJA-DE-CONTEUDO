// Service worker mínimo: notificações, clique abre a tela certa e aviso offline (sem cache, sem push).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const tab = list.find((c) => c.url.startsWith(self.location.origin));
      return tab ? tab.focus().then((c) => c.navigate(url)) : self.clients.openWindow(url);
    }),
  );
});

// Sem rede: a navegação mostra um aviso em vez da página de erro do navegador (nada fica em cache).
const OFFLINE = `<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0b0b0c"><title>FORJA</title>
<body style="margin:0;min-height:100dvh;display:grid;place-items:center;background:#0b0b0c;color:#e4e4e7;font:16px system-ui;text-align:center;padding:24px">
<div><img src="/icons/icon-192.png" width="72" height="72" alt="" style="border-radius:18px"><h1 style="font-size:20px;margin:16px 0 6px">Sem conexão</h1><p style="color:#a1a1aa;margin:0 0 20px">A FORJA precisa de internet. Tente de novo.</p>
<button onclick="location.reload()" style="min-height:48px;padding:0 24px;border:0;border-radius:999px;background:#2E6BFF;color:#fff;font:600 15px system-ui">Tentar de novo</button></div></body></html>`;
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
