// ROBOT RADAR FUTUR
// Collecte les actualites, elimine les doublons, classe, note, fait rediger
// par l'IA puis publie ou met en attente. Lancer : node robot/lancer.mjs
//
// Options (pour les tests) :
//   --sources <fichier>   autre liste de sources
//   --donnees <dossier>   dossier de sortie (par defaut site/data)
//   --etat <fichier>      fichier de memoire du robot (par defaut data/etat.json)
//   --sans-ia             ne pas appeler l'IA
//   --maintenant <date>   simuler une autre date

import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireFlux } from './lib/rss.mjs';
import { urlCanonique, identifiant, motsSignificatifs, memeSujet, couper } from './lib/texte.mjs';
import { choisirRubrique, noter, estHorsSujet } from './lib/score.mjs';
import { iaDisponible, rediger, grouper, choisirImage, modelesUtilises, chargerQuotas, lireQuotas, controlerTheme, appelerEtage, situerArticles, definirModeles, quotasAppris, lieuPropre } from './lib/ia.mjs';
import { verifierLieux } from './lib/lieux.mjs';
import { chargerModeles, decouvrirModeles } from './lib/decouverte.mjs';
import { corroborer } from './lib/verif.mjs';
import { HORS_SUJET, testUtile, comparatifsUtiles, memeObjet, ficheProduit, comparatif, comparatifGroupe, cleProduit, reperesPresse } from './lib/produits.mjs';
import { lirePage, lireHtml } from './lib/page.mjs';
import { photosArticle, analyserPhoto, retirerPhotosHorsSujet, extraireImages, photosDeReserve } from './lib/photos.mjs';
import { majBrief, notifier, poids } from './lib/extras.mjs';
import { majMot } from './lib/mot.mjs';
import { majPrix } from './lib/prix.mjs';
import { chercherVideo } from './lib/videos.mjs';
import { majCatalogue } from './lib/catalogue.mjs';
import { majVideos, candidatsVideo } from './lib/chaines.mjs';
import { generationDisponible, genererImage, candidatsCommons, candidatsOpenverse, candidatsWikipedia, nettoyerImages } from './lib/images.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (nom, defaut) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : defaut; };

const FICHIER_SOURCES = resolve(option('--sources', join(RACINE, 'config/sources.json')));
const DOSSIER = resolve(option('--donnees', join(RACINE, 'site/data')));
const FICHIER_ETAT = resolve(option('--etat', join(RACINE, 'data/etat.json')));
const SANS_IA = args.includes('--sans-ia');
const MAINTENANT = option('--maintenant') ? new Date(option('--maintenant')).getTime() : Date.now();
const DEBUT = Date.now();
const LIMITE_TOTALE = DEBUT + 19 * 60000;   // le travail GitHub est coupe a 30 min : au-dela de 19 min, on saute les etapes lentes et on enregistre
const tempsRestant = () => Date.now() < LIMITE_TOTALE;

// « Où en est cette technologie ? » n'a de sens que pour une technologie ou un produit : jamais pour un rachat, une loi, un piratage ou un événement
const SUJETS = ['technologie', 'produit', 'entreprise', 'evenement', 'loi', 'incident', 'etude'];
function etapeTechno(r) {
  const sujet = SUJETS.find(s => String(r?.sujet || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().startsWith(s)) || null;
  return { ...(sujet ? { sujet } : {}), maturite: (!sujet || sujet === 'technologie' || sujet === 'produit') && r?.maturite || 'non précisé' };
}
async function lireJSON(f, defaut) {
  try { return JSON.parse(await readFile(f, 'utf8')); } catch { return defaut; }
}
async function ecrireJSON(f, donnees) {
  await mkdir(dirname(f), { recursive: true });
  await writeFile(f, JSON.stringify(donnees, null, 1) + '\n');
}

// Pages de partage : une petite page par article avec son image et son titre (aperçu sur WhatsApp, Messages, X...),
// qui renvoie aussitot vers l'article dans le site. Les liens partages pointent vers ces pages.
const SITE_URL = process.env.RADAR_SITE_URL || (process.env.GITHUB_REPOSITORY ? `https://${process.env.GITHUB_REPOSITORY.split('/')[0]}.github.io/${process.env.GITHUB_REPOSITORY.split('/')[1]}/` : 'https://poulainnolanntech-lang.github.io/radar-futur/');
const echapper = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// memo : { fichier: date du dernier passage } ; une page reste en ligne 120 jours apres la sortie de l'article du fil,
// pour que les liens deja partages continuent de marcher (le site retrouve l'article dans ses archives).
async function ecrirePagesPartage(dossierSite, elements, memo = {}) {
  const dossier = join(dossierSite, 'a');
  await mkdir(dossier, { recursive: true });
  const maintenant = new Date(MAINTENANT).toISOString();
  for (const { fichier, route, titre, description, image, corps = [], date = '', sources = [], rubrique = '' } of elements) {
    memo[fichier] = maintenant;
    const img = image ? (/^https:\/\//.test(image) ? image : SITE_URL + image.replace(/^\.?\//, '')) : `${SITE_URL}images-site/partage.jpg`;
    const cible = `${SITE_URL}#/${route}`, adresse = `${SITE_URL}a/${fichier}`;
    // Vraie page lisible (et indexable par Google) : titre, chapeau, texte complet, sources, puis lien vers le site complet
    const ld = { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: String(titre).slice(0, 110), description, image: [img], inLanguage: 'fr', ...(date && { datePublished: date }),
      publisher: { '@type': 'Organization', name: 'Radar Futur', logo: { '@type': 'ImageObject', url: `${SITE_URL}icones/icone-512.png` } }, mainEntityOfPage: adresse };
    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${echapper(titre)} — Radar Futur</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="${echapper(description)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Radar Futur"><meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${echapper(titre)}"><meta property="og:description" content="${echapper(description)}">
<meta property="og:url" content="${adresse}"><meta property="og:image" content="${echapper(img)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${echapper(titre)}"><meta name="twitter:description" content="${echapper(description)}"><meta name="twitter:image" content="${echapper(img)}">
<link rel="canonical" href="${adresse}"><link rel="icon" href="${SITE_URL}icones/favicon-64.png"><link rel="apple-touch-icon" href="${SITE_URL}icones/apple-touch-icon.png"><meta name="theme-color" content="#0b1020">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>body{margin:0;font:18px/1.65 system-ui,-apple-system,"Segoe UI",sans-serif;background:#0b1020;color:#eceef0}header{display:flex;align-items:center;gap:12px;max-width:760px;margin:0 auto;padding:18px 22px}header img{width:40px;height:40px;border-radius:12px}header a{color:#fff;text-decoration:none;font-weight:800;font-size:1.15rem}main{max-width:760px;margin:0 auto;padding:6px 22px 60px}h1{font-size:clamp(1.7rem,4.5vw,2.5rem);line-height:1.15;margin:.3em 0}.rub{color:#ff7aa0;font-weight:700;font-size:.9rem}.chapo{font-size:1.15rem;color:#c9ced4}figure{margin:22px 0}figure img{width:100%;border-radius:16px}p{color:#d5d9de}.bouton{display:inline-block;margin:26px 0;padding:14px 22px;border-radius:999px;background:linear-gradient(110deg,#ff6a2b,#ff3d7f 50%,#13b5a6);color:#fff;font-weight:800;text-decoration:none}.sources{font-size:.9rem;color:#a1a8b0}.sources a{color:#9fe5dc}footer{max-width:760px;margin:0 auto;padding:0 22px 40px;color:#7d858e;font-size:.85rem}</style>
</head><body><header><img src="${SITE_URL}images-site/logo-site.webp" alt=""><a href="${SITE_URL}">Radar Futur</a></header>
<main><article>${rubrique ? `<div class="rub">${echapper(rubrique)}</div>` : ''}<h1>${echapper(titre)}</h1>${date ? `<p class="sources">Publié le ${new Date(date).toLocaleDateString('fr-FR', { dateStyle: 'long' })}</p>` : ''}<p class="chapo">${echapper(description)}</p>
${image ? `<figure><img src="${echapper(img)}" alt=""></figure>` : ''}${corps.map(p => `<p>${echapper(p)}</p>`).join('')}
<a class="bouton" href="${cible}">Ouvrir dans Radar Futur : écouter, résumer, poser une question à l’IA</a>
${sources.length ? `<p class="sources">Sources : ${sources.slice(0, 8).map(x => `<a href="${echapper(x.url)}" rel="nofollow noopener">${echapper(x.nom || x.titre || 'source')}</a>`).join(', ')}</p>` : ''}</article></main>
<footer>Radar Futur — l’actualité high-tech expliquée en français par l’IA, à partir des meilleurs médias.</footer></body></html>\n`;
    let avant = ''; try { avant = await readFile(join(dossier, fichier), 'utf8'); } catch { /* nouvelle page */ }
    if (avant !== html) await writeFile(join(dossier, fichier), html);
  }
  const limite = MAINTENANT - 120 * 864e5;
  for (const f of await readdir(dossier)) {
    if (!f.endsWith('.html')) continue;
    if (!memo[f]) memo[f] = maintenant;                    // page d'avant cette memoire : on lui laisse sa chance
    if (Date.parse(memo[f]) < limite) { await unlink(join(dossier, f)).catch(() => {}); delete memo[f]; }
  }
  return memo;
}

// Plan du site pour Google : accueil + toutes les pages d'articles, de tests et de comparatifs encore en ligne
async function ecrireSitemap(dossierSite, memo) {
  const urls = [`<url><loc>${SITE_URL}</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
    ...Object.entries(memo).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 4000).map(([f, d]) => `<url><loc>${SITE_URL}a/${f}</loc><lastmod>${d.slice(0, 10)}</lastmod></url>`),
    `<url><loc>${SITE_URL}mentions-legales.html</loc><changefreq>monthly</changefreq><priority>0.2</priority></url>`];
  await writeFile(join(dossierSite, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}

// Flux RSS des 40 derniers articles (pour les lecteurs de flux comme Feedly ou NetNewsWire)
async function ecrireRSS(dossierSite, articles) {
  const items = articles.slice(0, 40).map(a => `<item><title>${echapper(a.titre)}</title><link>${SITE_URL}a/${a.id}.html</link><guid isPermaLink="false">radar-futur-${a.id}</guid><pubDate>${new Date(a.date).toUTCString()}</pubDate><description>${echapper(a.chapo || a.resume)}</description>${a.image?.url ? `<enclosure url="${echapper(/^https:\/\//.test(a.image.url) ? a.image.url : SITE_URL + a.image.url)}" type="image/${/\.png/i.test(a.image.url) ? 'png' : /\.webp/i.test(a.image.url) ? 'webp' : 'jpeg'}" length="0"/>` : ''}</item>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Radar Futur</title><link>${SITE_URL}</link><description>L’actualité high-tech expliquée en français par l’IA</description><language>fr</language><lastBuildDate>${new Date(MAINTENANT).toUTCString()}</lastBuildDate>\n${items}\n</channel></rss>\n`;
  await writeFile(join(dossierSite, 'rss.xml'), xml);
}

async function telecharger(source) {
  if (source.fichier) return readFile(resolve(dirname(FICHIER_SOURCES), source.fichier), 'utf8');
  const rep = await fetch(source.url, {
    headers: { 'User-Agent': 'RadarFuturBot/1.0 (site d\'actualite technologique)', 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' },
    signal: AbortSignal.timeout(20000)
  });
  if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
  return rep.text();
}

async function principal() {
  const journal = [];
  // Sources : UNIQUEMENT la liste choisie et auditee chaque mois par l'IA (config/sources-auto.json).
  // config/sources.json ne sert que de point de depart, tant qu'aucun audit n'a encore ete fait.
  let { sources } = await lireJSON(FICHIER_SOURCES, { sources: [] });
  if (!option('--sources')) {
    const auto = await lireJSON(join(RACINE, 'config/sources-auto.json'), null);
    if (auto && Array.isArray(auto.sources) && auto.sources.length >= 10) sources = auto.sources;
  }
  const { rubriques } = await lireJSON(join(RACINE, 'config/rubriques.json'), { rubriques: [] });
  const reglages = await lireJSON(join(RACINE, 'config/reglages.json'), {});
  const etat = await lireJSON(FICHIER_ETAT, { vus: {} });
  const sante = etat.sante || {}; // nombre d'echecs consecutifs par source
  chargerQuotas(etat.quotas);
  // Modèles d'IA : liste et rangement automatiques (mis à jour chaque semaine), quotas réels appris
  Object.assign(quotasAppris, etat.quotasAppris || {});
  definirModeles((await chargerModeles(DOSSIER)).map(m => quotasAppris[m.cle] ? { ...m, rpd: quotasAppris[m.cle] } : m));
  // un fichier d'articles présent mais illisible arrête le passage : repartir de zéro viderait le site
  let publies = await readFile(join(DOSSIER, 'articles.json'), 'utf8').then(JSON.parse, e => { if (e.code === 'ENOENT') return []; throw e; });
  let attente = etat.attente || await lireJSON(join(DOSSIER, 'en-attente.json'), []);   // dans la mémoire du robot, hors du site : personne n'a besoin de la voir
  publies = publies.filter(p => !estHorsSujet({ titre: p.titreOriginal || p.titre }, reglages) && !(reglages.retires || []).includes(p.id));

  const vus = new Map(Object.entries(etat.vus || {}));
  const ageMax = reglages.ageMaxJours * 864e5;
  // File des articles deja reperes mais pas encore ecrits par l'IA : ils ne sont jamais abandonnes,
  // quel que soit leur age, et passent avant les autres au passage suivant.
  const fileAttente = (etat.file || []).map(x => ({ ...x, date: new Date(x.date) }));

  // 1. Collecte (6 flux en parallele au maximum)
  const actives = sources.filter(s => s.actif !== false && (sante[s.nom] || 0) < (reglages.sources?.echecsAvantPause ?? 12));
  const erreurs = [];
  const bruts = [];
  for (let i = 0; i < actives.length; i += 6) {
    await Promise.all(actives.slice(i, i + 6).map(async source => {
      try {
        const items = lireFlux(await telecharger(source)).slice(0, reglages.articlesMaxParSource);
        if (!items.length) throw new Error('flux vide ou illisible');
        for (const it of items) bruts.push({ ...it, source });
        sante[source.nom] = 0;
      } catch (e) {
        erreurs.push({ source: source.nom, erreur: e.message });
        sante[source.nom] = (sante[source.nom] || 0) + 1;
      }
    }));
  }

  // Les photos données par les flux sont gardées à part : elles servent aussi aux articles déjà en ligne restés sans photo
  etat.photosFlux = etat.photosFlux || {};
  for (const a of bruts) if (a.photos?.length) etat.photosFlux[urlCanonique(a.lien)] = a.photos.map(p => p.url).slice(0, 3);
  etat.photosFlux = Object.fromEntries(Object.entries(etat.photosFlux).slice(-1200));
  const photosDuFlux = url => (etat.photosFlux[urlCanonique(url)] || []).map(u => ({ url: u, alt: '', principale: true }));

  // 2. Filtrage : trop ancien, deja vu, hors sujet
  const nouveaux = [];
  const vusCeTour = new Set();
  for (const a of fileAttente) {
    a.canon = urlCanonique(a.lien);
    if (vusCeTour.has(a.canon)) continue;
    vusCeTour.add(a.canon); a.enFile = true;
    a.mots = motsSignificatifs(a.titre);
    nouveaux.push(a);
  }
  const pourDossiers = [];
  for (const a of bruts) {
    a.canon = urlCanonique(a.lien);
    if (vus.has(a.canon) || vusCeTour.has(a.canon)) continue;
    vusCeTour.add(a.canon);
    if (!a.date || MAINTENANT - a.date.getTime() > ageMax || a.date.getTime() > MAINTENANT + 36e5) continue;
    if (/(^|\s)(test|review|on a test[ée]|prise en main|essai)\b|\bvs\.?\b|comparatif|face[ -]à[ -]face|lequel choisir/i.test(a.titre)) pourDossiers.push(a);   // tests et comparatifs de la presse
    if (estHorsSujet(a, reglages)) continue;
    a.mots = motsSignificatifs(a.titre);
    nouveaux.push(a);
  }

  const versSource = a => ({ nom: a.source.nom, url: a.lien, titre: a.titre, date: (a.date instanceof Date ? a.date : new Date(a.date || MAINTENANT)).toISOString(), langue: a.source.langue, ...(a.verification ? { extrait: couper(a.extrait || '', 300), verification: true } : {}) });

  // 3. Un nouvel article parle d'un sujet deja publie ? On ajoute la source.
  const recents = publies.filter(p => MAINTENANT - Date.parse(p.date) < ageMax);
  const restants = [];
  let misAJour = 0;
  for (const a of nouveaux) {
    const existant = recents.find(p => p.sources.some(s => memeSujet(motsSignificatifs(s.titre), a.mots)));
    if (existant) {
      if (!existant.sources.some(s => s.nom === a.source.nom)) {
        existant.sources.push(versSource(a));
        existant.majLe = new Date(MAINTENANT).toISOString();
        existant.nbSources = new Set(existant.sources.map(s => s.nom)).size;
        if (existant.nbSources >= 2 && existant.score >= reglages.seuils.exceptionnel && !existant.aVerifier) existant.niveau = 'exceptionnel';
        misAJour++;
      }
    } else restants.push(a);
  }

  // 4. Regroupement des articles qui parlent du meme sujet
  const sujets = [];
  for (const a of restants.sort((x, y) => x.date - y.date)) {
    const s = sujets.find(s => s.articles.some(b => memeSujet(b.mots, a.mots)));
    if (s) s.articles.push(a); else sujets.push({ articles: [a] });
  }

  // 5. Rubrique et note
  const candidats = [];
  for (const s of sujets) {
    s.articles.sort((x, y) => y.source.fiabilite - x.source.fiabilite || x.date - y.date);
    s.date = new Date(Math.min(...s.articles.map(a => a.date.getTime())));
    s.id = identifiant(s.articles[0].canon);
    const { rubrique, pertinence } = choisirRubrique(s, rubriques);
    // Pas de rubrique evidente par mots-cles : on garde le sujet si la source est un site high-tech, l'IA choisira la rubrique
    s.rubrique = rubrique || s.articles[0].source.rubrique || 'informatique';
    Object.assign(s, noter(s, pertinence, reglages, MAINTENANT));
    if (s.score < reglages.seuils.publication || s.fiabiliteMax < reglages.seuils.fiabiliteMinimale) continue;
    candidats.push(s);
  }
  // 5 bis. L'IA repere les doublons en langues differentes (francais / anglais)
  const avecIA = !SANS_IA && iaDisponible(reglages);
  if (avecIA && candidats.length) {
    const { groupes, dejaPublies } = await grouper(candidats, recents, journal, reglages);
    const parId = new Map(candidats.map(s => [s.id, s]));
    for (const [idNouveau, idPublie] of Object.entries(dejaPublies)) {
      const s = parId.get(idNouveau), p = recents.find(x => x.id === idPublie);
      if (!s || !p) continue;
      for (const a of s.articles) if (!p.sources.some(x => x.nom === a.source.nom)) p.sources.push(versSource(a));
      p.majLe = new Date(MAINTENANT).toISOString();
      p.nbSources = new Set(p.sources.map(x => x.nom)).size;
      parId.delete(idNouveau);
      misAJour++;
    }
    for (const groupe of groupes) {
      const membres = (Array.isArray(groupe) ? groupe : []).map(id => parId.get(id)).filter(Boolean);
      if (membres.length < 2) continue;
      const [chef, ...autres] = membres;
      for (const s of autres) { chef.articles.push(...s.articles); parId.delete(s.id); }
      chef.articles.sort((x, y) => y.source.fiabilite - x.source.fiabilite || x.date - y.date);
      chef.date = new Date(Math.min(...chef.articles.map(a => a.date.getTime())));
      Object.assign(chef, noter(chef, choisirRubrique(chef, rubriques).pertinence, reglages, MAINTENANT));
    }
    candidats.length = 0;
    candidats.push(...parId.values());
  }
  // les sujets deja en file passent en premier, puis les plus importants
  candidats.sort((a, b) => (b.articles.some(x => x.enFile) - a.articles.some(x => x.enFile)) || b.score - a.score);

  // 6. Redaction par l'IA (les meilleurs sujets d'abord)
  let redactions = new Map();
  const videosParSujet = new Map();
  if (avecIA && candidats.length) {
    const aRediger = candidats.slice(0, reglages.ia.sujetsMaxParPassage ?? 500);
    // Verification sur Internet : pour les sujets importants ou douteux n'ayant qu'une source, on cherche
    // d'autres medias qui en parlent (Google Actualites) et on les ajoute comme sources a comparer.
    const aVerifierWeb = aRediger.filter(s => s.nbSources === 1 && (s.motsAVerifier.length || s.score >= (reglages.verification?.scoreMin ?? 45)))
      .slice(0, reglages.verification?.maxParPassage ?? 8);
    await Promise.all(aVerifierWeb.map(async s => {
      const trouves = await corroborer(s.articles[0], MAINTENANT).catch(() => []);
      for (const t of trouves) if (!s.articles.some(a => a.source.nom === t.source.nom)) s.articles.push(t);
      if (trouves.length) { s.verifieWeb = true; Object.assign(s, noter(s, choisirRubrique(s, rubriques).pertinence, reglages, MAINTENANT)); }
    }));
    const echeance = DEBUT + (reglages.ia.dureeMaxMinutes ?? 14) * 60000;
    // Lecture des articles complets (2 sources par sujet au maximum, 4 pages a la fois)
    const aLire = aRediger.flatMap(s => s.articles.filter(a => !a.verification).slice(0, 3).map(a => ({ s, a })));
    for (let i = 0; i < aLire.length; i += 4) {
      await Promise.all(aLire.slice(i, i + 4).map(async ({ s, a }) => {
        const page = await lirePage(a.lien);
        if (!page) return;
        a.texteComplet = page.texte;
        a.images = page.images;
      }));
    }
    redactions = await rediger(aRediger, reglages, journal, echeance);
  } else if (!avecIA && !SANS_IA) {
    journal.push(reglages.ia.publierSansIA ? 'IA non disponible : publication des extraits des sources.' : 'IA non disponible (clé MISTRAL_API_KEY absente ?) : les nouveaux articles attendent qu’elle le soit.');
  }

  // 7. Decision : publier, mettre en attente.
  // Sans redaction par l'IA, un sujet n'est pas publie : il est reporte au passage suivant
  // (sauf si le reglage publierSansIA est active).
  const reportes = new Set();
  let nbPublies = 0, nbAttente = 0;
  const aIllustrer = [];
  for (const s of candidats) {
    const r = redactions.get(s.id);
    if (!r && !reglages.ia.publierSansIA) { for (const a of s.articles) reportes.add(a.canon); continue; }
    if (r && r.horsSujet) continue;   // refuse par l'IA : hors du theme du site (marque comme vu, jamais publie)
    const premier = s.articles[0];
    const article = {
      id: s.id,
      titre: r ? couper(r.titre, 110) : premier.titre,
      titreOriginal: premier.titre,
      chapo: r?.chapo || null,
      resume: r ? r.resume : couper(premier.extrait || premier.titre, 280),
      corps: Array.isArray(r?.corps) ? r.corps.filter(p => typeof p === 'string' && p.trim()).slice(0, 8) : null,
      lexique: Array.isArray(r?.lexique) ? r.lexique.filter(l => l && l.terme && l.definition).slice(0, 6) : null,
      videos: [],
      image: null,
      details: r && (r.fonctionnement || r.applications) ? {
        fonctionnement: r.fonctionnement, innovation: r.innovation,
        applications: r.applications, limites: r.limites
      } : null,
      format: r?.format || 'extrait',
      ...(r?.sujetWikipedia ? { sujetWikipedia: couper(r.sujetWikipedia, 80) } : {}),
      ...(lieuPropre(r?.lieu) ? { lieu: lieuPropre(r.lieu) } : {}),
      ...(r?.rumeur ? { rumeur: 1 } : {}),
      ...(Array.isArray(r?.produits) && r.produits.length ? { produitsCites: r.produits.filter(p => p && p.nom).slice(0, 2).map(p => ({ nom: couper(p.nom, 80) })) } : {}),
      modeleIA: r?.modele || null,
      ...etapeTechno(r),
      redaction: r ? 'ia' : 'extrait',
      langueOrigine: premier.source.langue,
      rubrique: rubriques.some(x => x.id === r?.rubrique) ? r.rubrique : s.rubrique,
      verifieWeb: !!s.verifieWeb,
      score: s.score,
      niveau: 'standard',
      meconnue: s.nbSources === 1 && !s.officiel && s.signaux >= 2 && s.score >= 45 && s.score < reglages.seuils.exceptionnel,
      nbSources: s.nbSources,
      date: new Date(MAINTENANT).toISOString(),      // date de mise en ligne sur Radar Futur
      dateOriginale: s.date.toISOString(),           // date de l'article d'origine (information)
      majLe: null,
      sources: s.articles.map(versSource),
      sourcesRedigees: s.articles.length
    };

    const raisons = [];
    if (r?.doute && !r.rumeur) raisons.push(`Doute signalé par l'IA : ${r.raisonDoute || 'non précisé'}`);

    if (r) aIllustrer.push({ article, r });

    if (raisons.length) {
      attente = attente.filter(x => x.id !== article.id);
      attente.push({ ...article, aVerifier: raisons, recuLe: new Date(MAINTENANT).toISOString() });
      nbAttente++;
    } else {
      if (s.score >= reglages.seuils.exceptionnel && (s.nbSources >= 2 || s.officiel)) article.niveau = 'exceptionnel';
      publies = publies.filter(x => x.id !== article.id);
      publies.push(article);
      nbPublies++;
    }
  }

  // 7 (suite). Les articles mis de côté se règlent tout seuls : publiés si ce n'était pas un vrai doute (rumeur, date ou modèle inconnu de l'IA)
  // ou si un autre média confirme ; oubliés au bout de trois jours sinon. Personne n'a rien à valider.
  { let sortis = 0, essais = 0; const garder = [];
    for (const x of attente) {
      const motif = (x.aVerifier || []).join(' '), rumeur = /rumeur|fuite|leak|non officiel|pas (encore )?(été )?(annonc|confirm)|officiellement/i.test(`${motif} ${x.titre}`);
      const vraiDoute = /contredi|contradict|faux|fauss|trompeu|canular|sp[ée]culation pure/i.test(motif) && !/20(2[5-9]|3\d)|version|inconnu|n'existe|futur/i.test(motif);
      let ok = !vraiDoute;
      if (!ok && essais < 8 && tempsRestant()) { essais++; const src = x.sources?.[0]; const t = src ? await corroborer({ titre: x.titreOriginal || x.titre, source: { nom: src.nom, langue: src.langue || 'fr' } }, MAINTENANT).catch(() => []) : []; ok = t.length > 0; }
      if (ok) { const { aVerifier, recuLe, ...a } = x; if (rumeur) a.rumeur = 1; if (!publies.some(p => p.id === a.id)) { publies.push(a); sortis++; } }
      else if (MAINTENANT - Date.parse(x.recuLe) < 3 * 864e5) garder.push(x);
    }
    attente = garder; if (sortis) { publies.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)); journal.push(`Attente : ${sortis} article(s) publié(s)`); }
  }

  // 7 bis. Reecriture multi-sources : quand d'autres medias parlent d'un sujet deja publie, l'IA reecrit
  // l'article en croisant toutes les sources (et rattrape les articles publies sans IA).
  let nbRattrapes = 0;
  if (avecIA && Date.now() < DEBUT + (reglages.ia.dureeMaxMinutes ?? 14) * 60000) {
    const anciens = publies.filter(p => p.sources?.length && (p.redaction === 'extrait'
      || (p.sources.length > (p.sourcesRedigees || 1) && MAINTENANT - Date.parse(p.date) < ageMax)))
      .slice(0, reglages.ia.reecrituresParPassage ?? 3);
    for (const p of anciens) {
      if (!tempsRestant()) break;
      const sujet = { id: p.id, score: p.score, nbSources: p.nbSources, motsAVerifier: [],
        articles: p.sources.slice(0, 5).map(src => ({ titre: src.titre, extrait: src.extrait || '', lien: src.url, source: { nom: src.nom, langue: src.langue } })) };
      for (const a of sujet.articles.slice(0, 4)) { const page = await lirePage(a.lien); if (page) a.texteComplet = page.texte; }
      const r = (await rediger([sujet], reglages, journal)).get(p.id);
      if (!r) break;
      if (r.horsSujet) { publies = publies.filter(x => x.id !== p.id); continue; }
      Object.assign(p, {
        titre: couper(r.titre, 110), chapo: r.chapo || null, resume: r.resume,
        corps: Array.isArray(r.corps) ? r.corps.filter(x => typeof x === 'string' && x.trim()).slice(0, 8) : null,
        lexique: Array.isArray(r.lexique) ? r.lexique.filter(l => l && l.terme && l.definition).slice(0, 6) : null,
        details: r.fonctionnement || r.applications ? { fonctionnement: r.fonctionnement, innovation: r.innovation, applications: r.applications, limites: r.limites } : p.details,
        format: r.format || p.format, modeleIA: r.modele || p.modeleIA,
        rubrique: rubriques.some(x => x.id === r.rubrique) ? r.rubrique : p.rubrique,
        ...etapeTechno(r), redaction: 'ia', majLe: new Date(MAINTENANT).toISOString(), sourcesRedigees: p.sources.length
      });
      if (r.doute && !r.rumeur) {
        publies = publies.filter(x => x.id !== p.id);
        attente.push({ ...p, aVerifier: [`Doute signalé par l'IA : ${r.raisonDoute || 'non précisé'}`], recuLe: new Date(MAINTENANT).toISOString() });
      }
      if (!p.image || !p.videos?.length) aIllustrer.push({ article: p, r });
      nbRattrapes++;
    }
  }

  // 7 bis 2. Controle de la ligne editoriale sur les articles deja en ligne (quelques-uns a chaque passage)
  if (avecIA && tempsRestant()) {
    const aControler = publies.filter(p => !p.themeOK).slice(0, reglages.ia.controleParPassage ?? 15);
    try {
      const refuses = new Set(await controlerTheme(aControler, reglages));
      publies = publies.filter(p => !refuses.has(p.id));
      for (const p of aControler) if (!refuses.has(p.id)) p.themeOK = true;
      if (refuses.size) journal.push(`Contrôle du thème : ${refuses.size} article(s) retiré(s)`);
    } catch (e) { journal.push(`Contrôle du thème : ${e.message}`); }
  }

  // 7 ter. Illustrations : de VRAIES photos en priorite (photos de presse des sources et des autres medias
  // qui couvrent le sujet, Wikipedia, recherche d'images sur le produit). L'image IA n'est qu'un dernier recours (desactivable).
  const dossierImages = join(DOSSIER, '..', 'images');
  let generation = reglages.images?.generationIA === true && generationDisponible();
  let nbImages = 0, nbGenerees = 0, nbPhotos = 0;
  etat.photosVues = etat.photosVues || {};
  // une meme photo reprise par 3 articles differents = image « par defaut » d'un site (logo, bandeau) : on l'ecarte
  const interdites = new Set(Object.entries(etat.photosVues).filter(([, n]) => n >= 3).map(([u]) => u));
  const illustrer = async (article, { sourcesLues, r = {} }) => {
    const produitsNoms = (Array.isArray(r.produits) ? r.produits : []).map(p => p && p.nom).filter(Boolean);
    const sujets = [...new Set([...produitsNoms, r.sujetWikipedia].filter(x => x && String(x).length > 2))].slice(0, 2);
    const wiki = await candidatsWikipedia(sujets).catch(() => []);
    const photos = await photosArticle({ titre: article.titreOriginal || article.titre, sourcesLues, sujets, langue: article.langueOrigine === 'en' ? 'en' : 'fr', interdites, lireHtml, wiki, max: r.format === 'breve' ? 4 : 7 });
    if (!photos.length) return false;
    for (const p of photos) etat.photosVues[p.url] = (etat.photosVues[p.url] || 0) + 1;
    const [principale, ...autres] = photos.map(({ empreinte, ...p }) => p);
    if (article.image?.url && /^images\//.test(article.image.url)) await unlink(join(dossierImages, article.image.url.replace(/^images\//, ''))).catch(() => {});
    article.image = principale;
    article.galerie = autres;
    article.photosOK = 2;
    nbImages++; nbPhotos += photos.length;
    return true;
  };
  for (const { article, r } of aIllustrer) {
    if (!tempsRestant()) break;
    if (article.image && !article.image.ia && article.photosOK) continue;
    const sujet = candidats.find(s => s.id === article.id);
    const sourcesLues = (sujet?.articles || []).filter(a => !a.verification).slice(0, 3).map(a => ({ nom: a.source.nom, url: a.lien, images: [...photosDuFlux(a.lien), ...(a.images || [])] }));
    let ok = false;
    try { ok = await illustrer(article, { sourcesLues, r }); } catch (e) { journal.push(`Photos : ${e.message}`); }
    if (!ok && !article.image && generation && r.promptImage && nbGenerees < (reglages.images?.maxGenereesParPassage ?? 12)) {
      try { article.image = await genererImage(article, r.promptImage, dossierImages, reglages); nbGenerees++; nbImages++; }
      catch (e) { journal.push(`Images IA : ${e.message}`); generation = false; }
    }
  }
  // Les articles récents déjà en ligne : une photo principale qui n'est qu'une page de texte laisse sa place à une vraie photo de la galerie
  etat.photosLues = etat.photosLues || {};
  const aRelire = [...publies].filter(a => /^https:/.test(a.image?.url || '') && !etat.photosLues[a.image.url] && Date.now() - Date.parse(a.date) < 4 * 864e5).sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 24);
  for (let i = 0; i < aRelire.length && tempsRestant(); i += 6) await Promise.all(aRelire.slice(i, i + 6).map(async a => {
    const inf = await analyserPhoto(a.image.url); etat.photosLues[a.image.url] = Date.now();
    if (!inf?.texte) return;
    a.image.texte = true;
    for (const [k, g] of (a.galerie || []).entries()) {
      const x = await analyserPhoto(g.url); if (!x || x.texte) continue;
      a.galerie[k] = a.image; a.image = g; etat.photosLues[g.url] = Date.now(); break;
    }
    journal.push(`Photos : capture de texte ${a.image.texte ? 'gardée faute de mieux' : 'remplacée'} pour « ${a.titre} »`);
  }));
  etat.photosLues = Object.fromEntries(Object.entries(etat.photosLues).slice(-1500));

  // Photos sans rapport venues de la recherche d'images : retirees ; l'article sans photo repasse au rattrapage
  {
    let n = 0; for (const a of publies) { const k = retirerPhotosHorsSujet(a); if (k) { n += k; if (!a.image) a.photosOK = 0; } }
    if (n) journal.push(`Photos : ${n} photo(s) sans rapport retirée(s)`);
  }

  // Rattrapage : les articles deja en ligne sans photo, avec une image IA ou sans galerie recoivent de vraies photos
  {
    // un article resté sans photo a une nouvelle chance dès qu'un flux en donne une
    for (const a of publies) if ((!a.image || a.image.archive) && (a.photosOK || 0) >= 2 && !a.photoFlux && (a.sources || []).some(x => photosDuFlux(x.url).length)) { a.photosOK = 1; a.photoFlux = 1; }
    const aReprendre = publies.filter(a => (a.photosOK || 0) < 2 && (a.sources || []).some(x => !x.verification && x.url))
      .sort((a, b) => (!!a.image - !!b.image) || (!!(b.image?.ia) - !!(a.image?.ia)) || Date.parse(b.date) - Date.parse(a.date))
      .slice(0, reglages.images?.rattrapagePhotos ?? 30);
    for (let i = 0; i < aReprendre.length && tempsRestant(); i += 3) {
      await Promise.all(aReprendre.slice(i, i + 3).map(async a => {
        try {
          const srcs = (a.sources || []).filter(x => !x.verification && x.url).slice(0, 2);
          const htmls = await Promise.all(srcs.map(x => lireHtml(x.url)));
          const ok = await illustrer(a, { sourcesLues: srcs.map((x, k) => ({ nom: x.nom, url: x.url, images: [...photosDuFlux(x.url), ...(htmls[k] ? extraireImages(htmls[k], x.url) : [])] })), r: { format: a.format, sujetWikipedia: a.sujetWikipedia, produits: a.produitsCites } });
          if (!ok) a.photosOK = (a.photosOK || 0) + 1;   // deux essais au plus
        } catch (e) { journal.push(`Photos (rattrapage) : ${e.message}`); a.photosOK = (a.photosOK || 0) + 1; }
      }));
    }
  }
  // Aucun article ne reste sans image : à défaut, la photo du produit dans notre catalogue, puis celle d'un autre article sur le même sujet
  { const n = photosDeReserve(publies, await lireJSON(join(DOSSIER, 'catalogue', 'index.json'), [])); if (n) journal.push(`Photos : ${n} article(s) illustré(s) avec une photo du même sujet`); }
  etat.photosVues = Object.fromEntries(Object.entries(etat.photosVues).slice(-4000));

  // 7 quater. Video YouTube explicative (si la source n'en a pas) : 100 recherches gratuites par jour
  let nbVideos = 0;
  // anciennes videos choisies sans controle de langue : retirees (mieux vaut pas de video qu'une video hors sujet)
  for (const p of publies) if (p.videos?.length && !p.videoFr) p.videos = [];
  const jourVideo = new Date(MAINTENANT).toISOString().slice(0, 10);
  if (!etat.youtube || etat.youtube.jour !== jourVideo) etat.youtube = { jour: jourVideo, n: 0 };
  // Base de videos des chaines tech francaises (flux RSS, sans quota) : on essaie d'abord d'y trouver la video de chaque article,
  // pour les nouveaux articles et, petit a petit, pour les articles deja en ligne qui n'en ont pas.
  try {
    const baseVideos = await majVideos({ racine: RACINE, dossierDonnees: DOSSIER, etat, journal, tempsRestant });
    const verifier = async (art, cands) => {
      const j = await appelerEtage(reglages, 'outil', `Tu vérifies des vidéos YouTube de chaînes tech françaises pour un article. Choisis la vidéo qui parle VRAIMENT du même sujet précis que l'article (même produit, même annonce, même événement). Pas de vidéo d'un autre produit ou d'une autre génération. Si aucune ne convient, réponds -1.
Réponds en JSON : {"choix": -1}`, JSON.stringify({ article: { titre: art.titre, resume: String(art.resume || '').slice(0, 300) }, videos: cands.map((c, i) => ({ i, titre: c.titre, chaine: c.chaine, date: c.date.slice(0, 10), description: c.description.slice(0, 160) })) }), 200);
      return Number(j?.choix);
    };
    etat.videosVues = etat.videosVues || {};
    const produitsDe = new Map(aIllustrer.map(({ article, r }) => [article.id, r.produits]));
    const aChercher = [...aIllustrer.map(x => x.article).filter(a => publies.includes(a)), ...publies.filter(a => !produitsDe.has(a.id) && !etat.videosVues[a.id] && Date.now() - Date.parse(a.date) < 20 * 864e5).slice(0, 25)];
    let verifications = 0;
    for (const article of aChercher) {
      if (article.videos?.length || !tempsRestant() || verifications >= (reglages.videos?.verificationsParPassage ?? 12)) continue;
      etat.videosVues[article.id] = 1;
      const cands = candidatsVideo(article, baseVideos, produitsDe.get(article.id));
      if (!cands.length) continue;
      let i = 0;
      if (avecIA) { verifications++; try { i = await verifier(article, cands); } catch { i = -1; } }
      if (Number.isInteger(i) && cands[i]) { article.videos = [cands[i].id]; article.videoFr = true; nbVideos++; }
    }
    etat.videosVues = Object.fromEntries(Object.entries(etat.videosVues).slice(-3000));
  } catch (e) { journal.push(`Vidéos (chaînes) : ${e.message}`); }
  const ordreFormat = { complet: 0, moyen: 1, breve: 2 };
  for (const { article, r } of [...aIllustrer].sort((x, y) => (ordreFormat[x.r.format] ?? 3) - (ordreFormat[y.r.format] ?? 3))) {
    if (!tempsRestant()) break;
    if (article.videos?.length || !publies.includes(article)) continue;
    if (nbVideos >= (reglages.videos?.maxParPassage ?? 4) + 4) break;
    // quota de l'API YouTube (100 recherches/jour) epuise ou cle absente : recherche libre sur la page de YouTube
    const sansCle = !process.env.YOUTUBE_API_KEY || etat.youtube.n >= (reglages.videos?.maxParJour ?? 90);
    try {
      if (!sansCle) etat.youtube.n++;
      const verifierIA = avecIA ? async (art, candidats) => {
        const j = await appelerEtage(reglages, 'outil', `Tu vérifies des vidéos YouTube pour un article high-tech. Choisis la vidéo qui parle VRAIMENT du même sujet précis que l'article (même produit, même annonce), en français. Pas de vidéo générale, publicitaire, d'un autre produit ou trop ancienne. Si aucune ne convient, réponds -1.
Réponds en JSON : {"choix": -1}`, JSON.stringify({ article: { titre: art.titre, resume: art.resume }, videos: candidats.map((c, i) => ({ i, ...c })) }), 300);
        return Number(j?.choix);
      } : null;
      const v = await chercherVideo(article, { produits: r.produits, verifierIA, sansCle });
      if (v) { article.videos = [v]; article.videoFr = true; nbVideos++; }
    } catch (e) { journal.push(`Vidéo YouTube${sansCle ? ' (recherche libre)' : ''} : ${e.message}`); if (!sansCle) etat.youtube.n = 1e6; }
  }

  // 7 quinquies. Tests et comparatifs : catalogue des produits cites, fiches notees et comparatifs ecrits par l'IA
  const catalogue = await lireJSON(join(DOSSIER, 'produits.json'), []);
  let tests = await lireJSON(join(DOSSIER, 'tests.json'), []);
  let comparatifs = await lireJSON(join(DOSSIER, 'comparatifs.json'), []);
  tests = tests.filter(testUtile); comparatifs = comparatifsUtiles(comparatifs);
  const ajouterProduit = (p, origine, idArticle, lienPresse) => {
    if (!p || !p.nom || String(p.nom).length < 3) return;
    // pas de logiciel, systeme, service ou nom vague : un modele precis (marque + modele, au moins deux mots)
    if (HORS_SUJET.test(p.categorie || '')) return;
    if (String(p.nom).trim().split(/\s+/).length < 2 || /^(windows|android|ios|ipados|macos|linux|chatgpt|gemini|copilot|claude|one ui|hyperos|les |des |un |une )/i.test(String(p.nom).trim())) return;
    const cle = cleProduit(p.nom);
    let e = catalogue.find(x => x.cle === cle);
    if (!e) { e = { cle, nom: String(p.nom).slice(0, 80), marque: p.marque || '', categorie: String(p.categorie || '').toLowerCase(), gamme: String(p.gamme || '').toLowerCase(), origine, articles: [], ajouteLe: new Date(MAINTENANT).toISOString() }; catalogue.push(e); }
    if (idArticle && !e.articles.includes(idArticle)) e.articles.push(idArticle);
    if (lienPresse) { e.liensPresse = e.liensPresse || []; if (!e.liensPresse.some(l => l.url === lienPresse.url)) e.liensPresse.push(lienPresse); if (e.fiche && e.liensPresse.length <= 3) { e.fiche = null; e.essais = 0; e.impossible = false; } }
    return e;
  };
  for (const { article, r } of aIllustrer) if (publies.includes(article)) for (const p of (Array.isArray(r.produits) ? r.produits : []).slice(0, 2)) ajouterProduit(p, 'article', article.id);
  // tests et comparatifs publies par les medias : on recupere les produits et les paires a comparer
  etat.pairesPresse = etat.pairesPresse || [];
  if (avecIA && pourDossiers.length && tempsRestant()) {
    try {
      for (const r of await reperesPresse(pourDossiers, reglages)) {
        const prods = r.produits.map(nom => ajouterProduit({ nom, categorie: r.categorie, gamme: r.gamme }, 'presse', null, r.lien)).filter(Boolean);
        if (r.type === 'comparatif' && prods.length === 2) {
          const cle = [prods[0].cle, prods[1].cle].sort().join('|');
          const paire = etat.pairesPresse.find(x => x.cle === cle) || (etat.pairesPresse.push({ cle, a: prods[0].cle, b: prods[1].cle, liens: [] }), etat.pairesPresse.at(-1));
          if (!paire.liens.some(l => l.url === r.lien.url)) paire.liens.push(r.lien);
        }
      }
    } catch (e) { journal.push(`Tests de la presse : ${e.message}`); }
  }
  const jourDossier = new Date(MAINTENANT).toISOString().slice(0, 10);
  if (!etat.dossiers || etat.dossiers.jour !== jourDossier) etat.dossiers = { jour: jourDossier, fiches: 0, comparatifs: 0 };
  const regD = reglages.dossiers || {};
  if (avecIA && regD.actif !== false) {
    // une fiche par passage (les produits cites dans les articles d'abord, puis les rivaux proposes)
    const sansFiche = catalogue.filter(p => !p.fiche && !p.impossible && (p.essais || 0) < 2)
      .sort((x, y) => ({ presse: 0, article: 1 }[x.origine] ?? 2) - ({ presse: 0, article: 1 }[y.origine] ?? 2) || Date.parse(y.ajouteLe) - Date.parse(x.ajouteLe));
    for (const p of sansFiche.slice(0, regD.fichesParPassage ?? 1)) {
      if (!tempsRestant() || etat.dossiers.fiches >= (regD.fichesParJour ?? 8)) break;
      p.essais = (p.essais || 0) + 1;
      try {
        const artsSite = p.articles.map(id => publies.find(a => a.id === id)).filter(Boolean);
        // autres medias qui parlent du produit dans les flux du moment + articles d'origine de nos articles
        const motsP = cleProduit(p.nom).split(' ').filter(m => m.length > 1);
        const dansFlux = bruts.filter(a => { const t = cleProduit(a.titre); return motsP.filter(m => t.includes(m)).length >= Math.min(motsP.length, 3); })
          .map(a => ({ media: a.source?.nom || '', titre: a.titre, url: a.lien }));
        const origines = artsSite.flatMap(a => (a.sources || []).filter(x => !x.verification).map(x => ({ media: x.nom, titre: x.titre, url: x.url })));
        const f = await ficheProduit(p, artsSite, reglages, [...origines, ...dansFlux]);
        if (!f || f.insuffisant) { journal.push(`Test de ${p.nom} : pas assez d'informations (${f?.diag || '?'})`); if (p.essais >= 2) p.impossible = true; continue; }
        tests = tests.filter(t => t.id !== f.id); tests.push(f); p.fiche = f.id; etat.dossiers.fiches++;
        for (const nomRival of f.rivaux) ajouterProduit({ nom: nomRival, marque: '', categorie: p.categorie, gamme: p.gamme }, 'rival');
        journal.push(`Test écrit : ${f.produit} (${f.noteGlobale}/10)`);
      } catch (e) { journal.push(`Test de ${p.nom} : ${e.message}`); }
    }
    // un comparatif par passage : deux produits de la meme categorie et de la meme gamme
    if (tempsRestant() && etat.dossiers.comparatifs < (regD.comparatifsParJour ?? 4)) {
      const faits = new Set(comparatifs.map(c => [c.a, c.b].sort().join('|')));
      const recents = [...tests].sort((x, y) => Date.parse(y.date) - Date.parse(x.date));
      const memeFamille = (a, b) => b.id !== a.id && !memeObjet(a.produit, b.produit) && cleProduit(b.categorie) === cleProduit(a.categorie) && (!a.gamme || !b.gamme || cleProduit(a.gamme) === cleProduit(b.gamme)) && !faits.has([a.id, b.id].sort().join('|'));
      const rivaux = (a, b) => a.rivaux.some(n => cleProduit(n) === cleProduit(b.produit)) || b.rivaux.some(n => cleProduit(n) === cleProduit(a.produit));
      let paire = null, liens = [];
      for (const pp of etat.pairesPresse) {
        const a = tests.find(t => cleProduit(t.produit) === pp.a), b = tests.find(t => cleProduit(t.produit) === pp.b);
        if (a && b && !memeObjet(a.produit, b.produit) && !faits.has([a.id, b.id].sort().join('|'))) { paire = [a, b]; liens = pp.liens; break; }
      }
      if (!paire) for (const a of recents) { const b = recents.find(b => memeFamille(a, b) && rivaux(a, b)); if (b) { paire = [a, b]; break; } }
      if (!paire) for (const a of recents) { const b = recents.find(b => memeFamille(a, b)); if (b) { paire = [a, b]; break; } }
      // une fois sur deux (ou s'il n'y a pas de paire) : comparatif de groupe avec TOUS les produits comparables d'une meme gamme
      // (pas de nombre fixe ; refait quand un nouveau produit rejoint la famille)
      let groupe = null, cleFamille = '';
      if (!liens.length && (!paire || etat.dossiers.comparatifs % 2 === 1)) {
        const familles = new Map();
        for (const t of recents) { const k = `${cleProduit(t.categorie)}|${cleProduit(t.gamme || '')}`; if (!familles.has(k)) familles.set(k, []); familles.get(k).push(t); }
        for (const [k, liste] of [...familles].sort((x, y) => y[1].length - x[1].length)) {
          const choix = liste.slice(0, 14);   // au-dela, le tableau ne serait plus lisible : les plus recents
          const deja = comparatifs.find(c => c.groupe && c.famille === k);
          const membres = choix.map(t => t.id).sort().join('|');
          etat.groupesVus = etat.groupesVus || {};
          if (choix.length >= 3 && etat.groupesVus[k] !== membres && (!deja || deja.membres?.join('|') !== membres)) { groupe = choix; cleFamille = k; etat.groupesVus[k] = membres; break; }
        }
      }
      if (groupe) {
        try {
          const c = await comparatifGroupe(groupe, reglages, cleFamille);
          if (c) { c.famille = cleFamille; comparatifs = comparatifs.filter(x => x.id !== c.id); comparatifs.push(c); etat.dossiers.comparatifs++; journal.push(`Comparatif de groupe écrit : ${c.produits.map(p => p.nom).join(' / ')}`); }
        } catch (e) { journal.push(`Comparatif de groupe : ${e.message}`); }
      } else if (paire) {
        try {
          const c = await comparatif(paire[0], paire[1], reglages, liens);
          if (c) { comparatifs.push(c); etat.dossiers.comparatifs++; journal.push(`Comparatif écrit : ${c.produitA} / ${c.produitB}`); }
        } catch (e) { journal.push(`Comparatif : ${e.message}`); }
      }
    }
  }

  // 7 sexies. Catalogue des produits (comparateur et Labo IA) : fiches techniques et notes, quelques-unes par passage.
  // Il dispose d'une minute de plus que les autres etapes ; chaque fiche est limitee a 90 secondes.
  if (avecIA) {
    try {
      const produitsArticles = aIllustrer.filter(({ article }) => publies.includes(article)).flatMap(({ r }) => Array.isArray(r.produits) ? r.produits.filter(p => p && p.nom) : []);
      const c = await majCatalogue({ racine: RACINE, dossierDonnees: DOSSIER, etat, reglages, journal, produitsArticles, tempsRestant: () => Date.now() < LIMITE_TOTALE + 60000 });
      journal.push(`Catalogue : ${c.fiches} fiches, ${c.faites} traitée(s) ce passage, ${c.enFile} en file`);
    } catch (e) { journal.push(`Catalogue : ${e.message}`); }
  }

  // 8. Memoire du robot : on retient les adresses vues pendant 30 jours
  for (const a of bruts) vus.set(urlCanonique(a.lien), MAINTENANT);
  const file = nouveaux.filter(a => reportes.has(a.canon)).map(a => ({
    titre: a.titre, lien: a.lien, extrait: a.extrait, date: a.date.toISOString(), source: a.source
  }));
  for (const [u, t] of vus) if (MAINTENANT - t > 30 * 864e5) vus.delete(u);

  // 9. Tri, archivage et ecriture
  publies.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const garder = publies.slice(0, reglages.articlesMaxDansLeFichier);
  const archiver = publies.slice(reglages.articlesMaxDansLeFichier);
  for (const a of archiver) {
    const f = join(DOSSIER, 'archives', a.date.slice(0, 7) + '.json');
    const arch = await lireJSON(f, []);
    if (!arch.some(x => x.id === a.id)) { arch.push(a); await ecrireJSON(f, arch); }
  }

  // 9 quinquies. Chaque jour : nouveaux modèles d'IA gratuits (Google AI Studio, Groq), modèles retirés, réorganisation
  if (avecIA && tempsRestant() && (!etat.modelesMaj || Date.now() - etat.modelesMaj > 20 * 36e5 || etat.modelesVersion !== 2)) {
    etat.modelesMaj = Date.now(); etat.modelesVersion = 2;
    try {
      const r = await decouvrirModeles({ dossier: DOSSIER, journal, quotasAppris, tavilyCle: process.env.TAVILY_API_KEY,
        appeler: (systeme, utilisateur) => appelerEtage(reglages, 'fort', systeme, utilisateur, 400) });
      if (r) definirModeles(await chargerModeles(DOSSIER));
    } catch (e) { journal.push(`Modèles IA : ${e.message}`); }
  }
  // 9 quater. Prix vus dans les bons plans (flux RSS publics, sans IA)
  try { await majPrix({ racine: RACINE, dossierDonnees: DOSSIER, journal }); } catch (e) { journal.push(`Prix : ${e.message}`); }
  // 9 ter. Carte du monde : les articles sans lieu sont situés par lots (une requête pour 25 articles)
  if (avecIA && tempsRestant()) {
    const aSituer = garder.filter(a => !a.lieu && !a.lieuEssai).slice(0, reglages.carte?.parPassage ?? 50);
    for (let i = 0; i < aSituer.length && tempsRestant(); i += 25) {
      const lot = aSituer.slice(i, i + 25);
      try { const lieux = await situerArticles(lot, reglages); for (const a of lot) { if (lieux[a.id]) a.lieu = lieux[a.id]; else a.lieuEssai = 1; } }
      catch (e) { journal.push(`Carte : ${e.message}`); break; }
    }
  }
  try { etat.villes = etat.villes || {}; await verifierLieux(garder, etat.villes, journal); } catch (e) { journal.push(`Villes : ${e.message}`); }
  // 9 bis. Les briefs, le mot du jour et les notifications des grosses annonces
  if (avecIA && tempsRestant()) {
    const appelerExtra = (etage, systeme, utilisateur, max) => appelerEtage(reglages, etage, systeme, utilisateur, max);
    try { await majBrief({ dossier: DOSSIER, articles: garder, etat, appeler: appelerExtra, journal }); } catch (e) { journal.push(`Brief : ${e.message}`); }
    try { await majMot({ dossier: DOSSIER, articles: garder, etat, appeler: appelerExtra, journal, poids }); } catch (e) { journal.push(`Mot du jour : ${e.message}`); }
  }
  try { const n = await notifier({ articles: garder, etat, reglages, journal, dossier: DOSSIER }); if (n) journal.push(`Notifications envoyées : ${n}`); } catch (e) { journal.push(`Notifications : ${e.message}`); }
  await nettoyerImages(dossierImages, new Set([...garder, ...attente].map(a => a.id)));
  await ecrireJSON(join(DOSSIER, 'articles.json'), garder);
  await ecrireJSON(join(DOSSIER, 'produits.json'), catalogue.slice(-600));
  await ecrireJSON(join(DOSSIER, 'tests.json'), tests.slice(-400));
  await ecrireJSON(join(DOSSIER, 'comparatifs.json'), comparatifs.slice(-300));
  etat.attente = attente; await unlink(join(DOSSIER, 'en-attente.json')).catch(() => {});
  await ecrireJSON(join(DOSSIER, 'rubriques.json'), rubriques.map(({ id, nom, court }) => ({ id, nom, court })));
  try {
    etat.pagesPartage = await ecrirePagesPartage(dirname(DOSSIER), [
      ...garder.map(a => ({ fichier: `${a.id}.html`, route: `article/${encodeURIComponent(a.id)}`, titre: a.titre, description: a.chapo || a.resume, image: a.image?.url, corps: [a.chapo ? a.resume : '', ...(Array.isArray(a.corps) ? a.corps : [])].filter(Boolean), date: a.date, sources: (a.sources || []).filter(x => !x.verification), rubrique: (rubriques.find(r => r.id === a.rubrique) || {}).nom || '' })),
      ...tests.slice(-400).map(t => ({ fichier: `test-${t.id}.html`, route: `test/${encodeURIComponent(t.id)}`, titre: t.titre || `${t.produit} : test et note`, description: t.verdict || t.resume, image: t.image?.url })),
      ...comparatifs.slice(-300).map(c => ({ fichier: `comparatif-${c.id}.html`, route: `comparatif/${encodeURIComponent(c.id)}`, titre: c.titre, description: c.intro, image: c.image?.url }))
    ], etat.pagesPartage || {});
    await ecrireRSS(dirname(DOSSIER), garder);
    await ecrireSitemap(dirname(DOSSIER), etat.pagesPartage);
  } catch (e) { journal.push(`Pages de partage : ${e.message}`); }
  await ecrireJSON(join(DOSSIER, 'meta.json'), {
    derniereMiseAJour: new Date(MAINTENANT).toISOString(),
    articles: garder.length,
    enAttente: attente.length,
    archives: (await readdir(join(DOSSIER, 'archives')).catch(() => [])).filter(f => /^\d{4}-\d\d\.json$/.test(f)).map(f => f.slice(0, 7)).sort(),
    sourcesLues: actives.length - erreurs.length,
    sourcesEnErreur: erreurs,
    iaUtilisee: redactions.size > 0 || nbRattrapes > 0,
    modelesIA: [...modelesUtilises],
    imagesAjoutees: nbImages,
    imagesGenerees: nbGenerees,
    photos: nbPhotos,
    articlesRattrapes: nbRattrapes
  });
  await ecrireJSON(FICHIER_ETAT, { vus: Object.fromEntries(vus), sante, file, quotas: lireQuotas(), youtube: etat.youtube, dossiers: etat.dossiers, groupesVus: etat.groupesVus || {}, pagesPartage: etat.pagesPartage || {}, pairesPresse: (etat.pairesPresse || []).slice(-200), catalogue: etat.catalogue, chaines: etat.chaines, videosVues: etat.videosVues, photosVues: etat.photosVues, photosLues: etat.photosLues, photosFlux: etat.photosFlux, attente: etat.attente || [], villes: etat.villes || {}, briefEssai: etat.briefEssai, motEssai: etat.motEssai, notifs: etat.notifs, modelesMaj: etat.modelesMaj, quotasAppris });

  console.log(`Sources lues : ${actives.length - erreurs.length}/${actives.length}`);
  for (const e of erreurs) console.log(`  ! ${e.source} : ${e.erreur}`);
  console.log(`Articles récupérés : ${bruts.length}, nouveaux : ${nouveaux.length}, sujets : ${sujets.length}`);
  console.log(`Publiés : ${nbPublies}, en attente : ${nbAttente}, reportés au prochain passage : ${new Set([...reportes]).size}, articles complétés par une nouvelle source : ${misAJour}`);
  console.log(`Rédaction IA : ${redactions.size} nouveau(x) sujet(s), ${nbRattrapes} ancien(s) réécrit(s), avec ${[...modelesUtilises].join(', ') || 'aucun modèle'}`);
  console.log(`Images : ${nbImages} article(s) illustré(s), ${nbPhotos} vraie(s) photo(s), ${nbGenerees} image(s) IA`);
  for (const l of journal) console.log(`  ${l}`);
}

principal().catch(e => { console.error('Erreur du robot :', e); process.exit(1); });
