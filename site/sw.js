// Radar Futur : programme hors ligne de l'application.
// Pages, styles et scripts : la version en mémoire tout de suite, mise à jour en arrière-plan.
// Données (articles, tests...) : le réseau d'abord, la mémoire si pas de connexion.
// V doit être la même que le « ?v= » des fichiers dans index.html : ainsi un ancien fichier ne se mélange jamais au nouveau.
const V = '2026-12-31-r113';
const VERSION = `rf-${V}`;
const COQUILLE = ['./', 'index.html', `css/style.css?v=${V}`, `js/app.js?v=${V}`, `js/ouverture.js?v=${V}`, `js/trouver.js?v=${V}`, `js/produits.js?v=${V}`, `js/achat.js?v=${V}`, `js/orbe.js?v=${V}`, `js/liquide.js?v=${V}`, `js/extras.js?v=${V}`, `js/coulisses.js?v=${V}`, `js/explorer.js?v=${V}`, `js/config.js?v=${V}`, 'manifest.webmanifest', 'favicon.svg',
  'icones/icone-192.png', 'icones/icone-512.png', 'icones/favicon-64.png', 'images-site/orbe-ia.webp', 'images-site/orbe-ia-2.webp', 'images-site/icone-assistant.webp',
  'images-site/orbe-ia-grande.webp', 'images-site/logo-site.webp', 'images-site/ouverture-planete.webp', 'images-site/ouverture-details.webp', 'fontes/titre.woff2', 'fontes/lecture.woff2', 'mentions-legales.html', '404.html'];
// À l'installation : seulement ce qu'il faut pour ouvrir l'accueil. Les gros fichiers (8 Mo) suivent, une fois l'accueil affiché.
const DONNEES = ['data/une.json', 'data/rubriques.json', 'data/meta.json', 'data/brief.json', 'data/briefs.json', 'data/mot.json'];
const LOURDES = ['data/articles.json', 'data/tests.json', 'data/comparatifs.json'];

// Sécurité : si la mémoire du navigateur se bloque (ça arrive, surtout sur téléphone), on n'attend jamais plus de quelques
// secondes : on passe directement par Internet. Avant, une mémoire bloquée affichait « Site inaccessible ».
const delai = (p, ms, defaut) => Promise.race([p, new Promise(ok => setTimeout(() => ok(defaut), ms))]);
const ouvrir = () => delai(caches.open(VERSION).catch(() => null), 2500, null);
const chercher = (c, req, opt) => c ? delai(c.match(req, opt).catch(() => null), 2000, null) : Promise.resolve(null);
const ranger = (c, cle, r) => { if (c) c.put(cle, r).catch(() => {}); };

self.addEventListener('install', e => {
  // chaque fichier est ajouté séparément : un fichier manquant ne bloque plus l'installation de l'application
  e.waitUntil(delai(caches.open(VERSION).then(c => Promise.all([...COQUILLE, ...DONNEES].map(f => c.add(new Request(f, { cache: f.startsWith('fontes/') ? 'default' : 'reload' })).catch(() => {})))).catch(() => {}), 20000)
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(delai(caches.keys().then(cles => Promise.all(cles.filter(k => k !== VERSION).map(k => caches.delete(k).catch(() => {})))).catch(() => {}), 5000)
    .then(() => self.clients.claim()));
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
  if (/\.(mp4|webm)$/i.test(url.pathname)) return;                       // vidéos météo : lecture directe par le navigateur (requêtes partielles)
  if (url.pathname.endsWith('carte.json')) { e.respondWith(reseauDabord(req)); return; }
  if (req.mode === 'navigate') e.respondWith(page(req));                 // ouverture du site ou de l'application
  else if (url.pathname.includes('/data/')) e.respondWith(reseauDabord(req));
  else if (url.pathname.includes('/images/')) e.respondWith(memoireDabord(req));
  else if (url.pathname.includes('/a/') || url.pathname.endsWith('rss.xml')) return;      // pages de partage et flux : toujours le réseau
  else e.respondWith(memoireEtMiseAJour(req));
});
// La page elle-même : la mémoire tout de suite (ouverture instantanée, même avec un réseau lent). Une nouvelle version du site
// s'installe toujours en arrière-plan avec ce fichier : sa page est rangée avec elle, on ne mélange donc jamais deux versions.
async function page(req) {
  const c = await ouvrir(), accueil = new URL(req.url).pathname.replace(/index\.html$/, '') === new URL(self.registration.scope).pathname;
  if (accueil) {
    // une nouvelle version vient-elle de sortir ? On demande en moins d'une seconde (l'animation d'ouverture couvre l'attente) ;
    // sans réponse, ou si rien n'a changé : la page en mémoire, aussitôt.
    const m = await chercher(c, 'index.html');
    if (m) {
      const enLigne = navigator.onLine === false ? null : await delai(fetch('sw.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => (t.match(/const V = '([^']+)'/) || [])[1] || null).catch(() => null), 750, null);
      if (enLigne && enLigne !== V) { const r = await delai(fetch('index.html', { cache: 'no-store' }).catch(() => null), 1500, null); if (r && r.ok) return r; }
      return m;
    }
  }
  try {
    const r = await delai(fetch(req), 6000, null);
    if (r && (r.ok || r.type === 'opaqueredirect')) { return r; }
    if (r) return r;
  } catch { /* hors connexion */ }
  return (await chercher(c, req, { ignoreSearch: true })) || (await chercher(c, 'index.html')) || fetch(req);
}
async function reseauDabord(req) {
  const c = await ouvrir(), cle = req.url.split('?')[0];     // une seule copie par fichier, quel que soit le « ?v= »
  try { const r = await fetch(req); if (r.ok) ranger(c, cle, r.clone()); return r; }
  catch { return (await chercher(c, cle)) || new Response(/meta|rubriques|une\.json/.test(cle) ? 'null' : '[]', { headers: { 'Content-Type': 'application/json' } }); }
}
async function memoireDabord(req) {
  const c = await ouvrir(), m = await chercher(c, req);
  if (m) return m;
  try { const r = await fetch(req); if (r.ok || r.type === 'opaque') { ranger(c, req, r.clone()); nettoyerPlusTard(); } return r; } catch { return Response.error(); }
}
async function memoireEtMiseAJour(req) {
  const c = await ouvrir();
  const m = await chercher(c, req);
  const frais = fetch(req).then(r => { if (r.ok) ranger(c, req, r.clone()); return r; }).catch(() => null);
  return m || (await frais) || fetch(req);
}

// Vraies notifications : le message arrive vide, on va lire ce qu'il faut afficher (voir alertes/worker.js)
const ALERTES = 'https://radar-futur-alertes.nolann-nxt.workers.dev/';
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let n = {}; try { const r = await delai(fetch(`${ALERTES}derniere`, { cache: 'no-store' }), 8000, null); if (r?.ok) n = await r.json(); } catch { /* pas de réseau : message simple */ }
    await self.registration.showNotification(n.titre || 'Du nouveau sur Radar Futur', { body: n.corps || 'Touchez pour voir les dernières actus.', icon: 'icones/icone-192.png', badge: 'icones/badge-96.png', tag: n.id || 'radar-futur', lang: 'fr', data: { lien: n.lien || '#/' } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const lien = String(e.notification.data?.lien || '#/'), url = new URL(lien.startsWith('#/') ? lien : '#/', self.registration.scope).href;
  e.waitUntil((async () => {
    const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of l) { try { await c.navigate(url); return await c.focus(); } catch { /* fenêtre d'un autre programme : on en ouvre une */ } }
    return self.clients.openWindow(url);
  })());
});

// Mise à jour en arrière-plan (navigateurs qui le permettent, application installée) : on récupère les nouveaux articles
self.addEventListener('periodicsync', e => {
  if (e.tag !== 'articles') return;
  e.waitUntil(caches.open(VERSION).then(c => Promise.all([...DONNEES, ...LOURDES].map(f => fetch(f, { cache: 'no-store' }).then(r => r.ok && c.put(f, r)).catch(() => {})))));
});
// Les images déjà vues restent disponibles ; on limite la mémoire à environ 300 images
let nettoyage = 0;
function nettoyerPlusTard() { clearTimeout(nettoyage); nettoyage = setTimeout(nettoyerImages, 5000); }
async function nettoyerImages() {
  const c = await ouvrir(); if (!c) return;
  const cles = (await c.keys()).filter(r => (/\.(jpe?g|png|webp|avif)(\?|$)/i.test(r.url) || /wsrv\.nl/.test(r.url)) && !/images-site|icones/.test(r.url));
  const ici = cles.filter(r => new URL(r.url).origin === location.origin), ailleurs = cles.filter(r => new URL(r.url).origin !== location.origin);
  // les images d'autres sites prennent beaucoup de place en mémoire (réponses « opaques ») : on en garde moins
  for (const r of [...ici.slice(0, Math.max(0, ici.length - 300)), ...ailleurs.slice(0, Math.max(0, ailleurs.length - 160))]) await c.delete(r);
}
self.addEventListener('message', e => {
  if (e.data === 'nettoyer') nettoyerImages();
  // lecture hors connexion : les gros fichiers, déjà téléchargés par la page, sont rangés sans rien retélécharger
  if (e.data?.lourdes) e.waitUntil(ouvrir().then(c => c && Promise.all(LOURDES.map(async f => {
    if (await c.match(f)) return;
    const r = await fetch(new Request(String(e.data.lourdes[f.slice(5)] || f), { cache: 'force-cache' })).catch(() => null); if (r?.ok) await c.put(f, r).catch(() => {});
  }))));
});
