// Jouer sans réseau. Ce fichier ne garde rien tout seul : les pages et les jeux y sont mis par « Garder des jeux », et effacés à la déconnexion.
// Il ne regarde que l'espace élève, et n'intervient que si le réseau ne répond pas.
const NOM = "architect-hors-ligne";
const COQUE = "/hors-ligne";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

const coque = async () => (await caches.match(COQUE, { cacheName: NOM })) ?? Response.error();
const versCoque = async () => ((await caches.match(COQUE, { cacheName: NOM })) ? Response.redirect(COQUE, 302) : Response.error());

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") {
    if (u.pathname === COQUE) e.respondWith(fetch(e.request).catch(coque));
    else if (/^\/eleve(?:\/|$)/.test(u.pathname)) e.respondWith(fetch(e.request).catch(versCoque));
  } else if (u.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(u.pathname, { cacheName: NOM }).then((r) => r ?? fetch(e.request)));
  }
});
