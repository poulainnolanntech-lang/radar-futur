// Radar Futur : programme hors ligne de l'application.
// Pages et styles : on sert la version en memoire puis on la met a jour en fond.
// Donnees (articles, tests...) : le reseau d'abord, la memoire si pas de connexion.
const VERSION = 'rf-2026-12-07-d';
const COQUILLE = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/config.js', 'favicon.svg', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/favicon-64.png', 'images-site/orbe-ia.webp', 'images-site/orbe-ia-grande.webp', 'images-site/logo-site.webp', 'mentions-legales.html'];
const DONNEES = ['data/articles.json', 'data/rubriques.json', 'data/tests.json', 'data/comparatifs.json', 'data/meta.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(COQUILLE).then(() => Promise.all(DONNEES.map(f => c.add(f).catch(() => {})))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(cles => Promise.all(cles.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) {
    // polices Google et images libres : memoire d'abord
    if (/fonts\.(googleapis|gstatic)\.com/.test(url.host) || req.destination === 'image' || /\.(jpe?g|png|webp|avif)(\?|$)/i.test(url.pathname)) e.respondWith(memoireDabord(req));
    return;
  }
  if (url.pathname.includes('/data/')) e.respondWith(reseauDabord(req));
  else if (url.pathname.includes('/images/')) e.respondWith(memoireDabord(req));
  else e.respondWith(memoireEtMiseAJour(req));
});
async function reseauDabord(req) {
  const c = await caches.open(VERSION);
  try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
  catch { return (await c.match(req, { ignoreSearch: true })) || new Response('[]', { headers: { 'Content-Type': 'application/json' } }); }
}
async function memoireDabord(req) {
  const c = await caches.open(VERSION), m = await c.match(req);
  if (m) return m;
  try { const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; } catch { return Response.error(); }
}
async function memoireEtMiseAJour(req) {
  const c = await caches.open(VERSION), m = await c.match(req, { ignoreSearch: true });
  const frais = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
  return m || (await frais) || (await c.match('index.html')) || Response.error();
}

// Mise a jour en arriere-plan (navigateurs qui le permettent, application installee) : on recupere les nouveaux articles
self.addEventListener('periodicsync', e => {
  if (e.tag !== 'articles') return;
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(['data/articles.json', 'data/tests.json', 'data/comparatifs.json', 'data/meta.json']
    .map(f => fetch(f, { cache: 'no-store' }).then(r => r.ok && c.put(f, r)).catch(() => {})))));
});
// Les images deja vues restent disponibles ; on limite la memoire a environ 300 images
async function nettoyerImages() {
  const c = await caches.open(VERSION), cles = (await c.keys()).filter(r => /\.(jpe?g|png|webp|avif)(\?|$)/i.test(r.url) || r.destination === 'image');
  for (const r of cles.slice(0, Math.max(0, cles.length - 300))) await c.delete(r);
}
self.addEventListener('message', e => { if (e.data === 'nettoyer') nettoyerImages(); });
