// Service worker mínimo do painel: permite instalar como aplicativo. Não guarda nada em cache
// (pedidos precisam estar sempre atualizados), só repassa as requisições para a rede.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
