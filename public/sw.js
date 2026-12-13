// Service worker mínimo: só mostra notificações e abre a tela certa no clique (sem cache, sem push).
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
