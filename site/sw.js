// Radar Futur : programme hors ligne de l'application.
// Pages, styles et scripts : la version en mémoire tout de suite, mise à jour en arrière-plan.
// Données (articles, tests...) : le réseau d'abord, la mémoire si pas de connexion.
// V doit être la même que le « ?v= » des fichiers dans index.html : ainsi un ancien fichier ne se mélange jamais au nouveau.
const V = '2026-12-13-r15';
const VERSION = `rf-${V}`;
const COQUILLE = ['./', 'index.html', `css/style.css?v=${V}`, `js/app.js?v=${V}`, `js/produits.js?v=${V}`, `js/orbe.js?v=${V}`, `js/extras.js?v=${V}`, `js/meteo-scene.js?v=${V}`, `js/config.js?v=${V}`, 'manifest.webmanifest', 'favicon.svg',
  'icones/icone-192.png', 'icones/icone-512.png', 'icones/favicon-64.png', 'images-site/orbe-ia.webp', 'images-site/orbe-ia-2.webp',
  'images-site/orbe-ia-grande.webp', 'images-site/logo-site.webp', 'mentions-legales.html', '404.html'];
const DONNEES = ['data/articles.json', 'data/rubriques.json', 'data/tests.json', 'data/comparatifs.json', 'data/meta.json', 'data/brief.json'];

self.addEventListener('install', e => {
  // chaque fichier est ajouté séparément : un fichier manquant ne bloque plus l'installation de l'application
  e.waitUntil(caches.open(VERSION).then(c => Promise.all([...COQUILLE, ...DONNEES].map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {}))))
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
    // polices Google et images : mémoire d'abord
    if (/fonts\.(googleapis|gstatic)\.com/.test(url.host) || req.destination === 'image' || /\.(jpe?g|png|webp|avif)(\?|$)/i.test(url.pathname)) e.respondWith(memoireDabord(req));
    return;
  }
  if (url.pathname.includes('/audio/')) { if (url.pathname.endsWith('index.json')) e.respondWith(reseauDabord(req)); return; }   // voix : lecture directe (avance rapide possible)
  if (url.pathname.includes('/data/')) e.respondWith(reseauDabord(req));
  else if (url.pathname.includes('/images/')) e.respondWith(memoireDabord(req));
  else if (url.pathname.includes('/a/') || url.pathname.endsWith('rss.xml')) return;      // pages de partage et flux : toujours le réseau
  else e.respondWith(memoireEtMiseAJour(req));
});
async function reseauDabord(req) {
  const c = await caches.open(VERSION), cle = req.url.split('?')[0];     // une seule copie par fichier, quel que soit le « ?v= »
  try { const r = await fetch(req); if (r.ok) c.put(cle, r.clone()); return r; }
  catch { return (await c.match(cle)) || new Response(/meta|rubriques/.test(cle) ? 'null' : '[]', { headers: { 'Content-Type': 'application/json' } }); }
}
async function memoireDabord(req) {
  const c = await caches.open(VERSION), m = await c.match(req);
  if (m) return m;
  try { const r = await fetch(req); if (r.ok || r.type === 'opaque') { c.put(req, r.clone()); nettoyerPlusTard(); } return r; } catch { return Response.error(); }
}
async function memoireEtMiseAJour(req) {
  const c = await caches.open(VERSION);
  // les pages se retrouvent même avec « ?source=application » ; les styles et scripts, seulement dans leur version exacte
  const m = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
  const frais = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
  return m || (await frais) || (req.mode === 'navigate' && await c.match('index.html')) || Response.error();
}

// Mise à jour en arrière-plan (navigateurs qui le permettent, application installée) : on récupère les nouveaux articles
self.addEventListener('periodicsync', e => {
  if (e.tag !== 'articles') return;
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(DONNEES.map(f => fetch(f, { cache: 'no-store' }).then(r => r.ok && c.put(f, r)).catch(() => {})))));
});
// Les images déjà vues restent disponibles ; on limite la mémoire à environ 300 images
let nettoyage = 0;
function nettoyerPlusTard() { clearTimeout(nettoyage); nettoyage = setTimeout(nettoyerImages, 5000); }
async function nettoyerImages() {
  const c = await caches.open(VERSION), cles = (await c.keys()).filter(r => (/\.(jpe?g|png|webp|avif)(\?|$)/i.test(r.url) || /wsrv\.nl/.test(r.url)) && !/images-site|icones/.test(r.url));
  const ici = cles.filter(r => new URL(r.url).origin === location.origin), ailleurs = cles.filter(r => new URL(r.url).origin !== location.origin);
  // les images d'autres sites prennent beaucoup de place en mémoire (réponses « opaques ») : on en garde moins
  for (const r of [...ici.slice(0, Math.max(0, ici.length - 300)), ...ailleurs.slice(0, Math.max(0, ailleurs.length - 160))]) await c.delete(r);
}
self.addEventListener('message', e => { if (e.data === 'nettoyer') nettoyerImages(); });
