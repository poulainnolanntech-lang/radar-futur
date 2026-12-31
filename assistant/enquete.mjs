// Enquete sur un produit : rassemble ce qu'on trouve gratuitement sur Internet, puis l'IA en tire
// une fiche normalisee (caracteristiques de la categorie, notes par critere, avis de la presse, sources).
// Utilise par le robot (catalogue, sur GitHub) et par l'assistant (Labo IA, sur Cloudflare).
//
// Sources, de la plus structuree a la plus large :
//  1. Wikipedia (francais puis anglais) : texte, fiche technique (infobox) et photo libre de droits ;
//  2. GSMArena pour les smartphones, tablettes et montres (fiche technique tres complete) ;
//  3. Google Actualites : titres des tests de la presse (souvent avec la note) ;
//  4. Tavily (recherche web, 1 000 recherches gratuites par mois) si la cle TAVILY_API_KEY existe.
import { CATEGORIES, categorie, devinerCategorie, noteGlobale } from './categories.mjs';

const UA = { 'User-Agent': 'RadarFutur/2.0 (https://poulainnolanntech-lang.github.io/radar-futur/; fiches produits)' };
export const sansAccents = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const mots = s => sansAccents(s).replace(/[^a-z0-9+]+/g, ' ').trim().split(' ').filter(Boolean);
const decoder = t => String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const coupe = (s, n) => String(s || '').slice(0, n);
export const identifiantProduit = nom => mots(nom).join('-').slice(0, 80);

// Le titre trouve correspond-il au produit cherche ? Tous les mots contenant un chiffre (S26, 990, M5...)
// doivent y etre, et la majorite des autres aussi : on ne confond pas un Galaxy S25 avec un S26.
export function correspondance(nom, titre) {
  // « go » et « to » ne sont des unités qu'après un nombre (256 Go) : le « Go » de « JBL Go 4 » fait partie du nom
  const a = mots(nom).filter((m, i, l) => !['de', 'la', 'le', 'the', 'pouces', 'edition'].includes(m) && !(['go', 'to'].includes(m) && /^\d+$/.test(l[i - 1] || ''))), b = new Set(mots(titre));
  if (!a.length) return 0;
  const chiffres = a.filter(m => /\d/.test(m));
  if (chiffres.some(m => !b.has(m) && ![...b].some(x => x.replace(/[^0-9a-z]/g, '') === m.replace(/[^0-9a-z]/g, '')))) return 0;
  // la marque (premier mot) est souvent absente des titres (« Galaxy S26 » sur GSMArena) : on ne la compte pas
  // … sauf si ce qui reste ne veut rien dire tout seul (« 4 », « go 4 ») : là, sans la marque, ce n'est pas le même produit
  const reste = a.slice(1), parlant = reste.some(m => /^[a-z]{4,}$/.test(m)) && reste.length > 1 || reste.some(m => /\d/.test(m) && /[a-z]/.test(m) && m.length >= 3);
  if (!b.has(a[0]) && a.length > 1 && !parlant) return 0;
  const base = !b.has(a[0]) && a.length > 1 ? reste : a;
  return base.filter(m => b.has(m)).length / base.length;
}

// « Xiaomi 18 Fold » n'est pas le « Xiaomi 18 » : la page d'une autre version du produit ne doit jamais remplir sa fiche
const VERSIONS = /^(pro|max|ultra|fold|flip|mini|lite|fe|se|air|plus|neo|turbo|slim|edge)$/;
export const autreVersion = (nom, titre) => {
  const clair = t => mots(String(t).replace(/\([^)]*\)/g, ' ').replace(/\+/g, ' plus ')), a = new Set(clair(nom));
  // une page commune (« Galaxy Z Fold 8 et Z Flip 8 ») reste bonne si l'une de ses parties est le bon produit
  return String(titre).split(/\s(?:et|and|&|\/)\s|,/).every(t => clair(t).some(m => VERSIONS.test(m) && !a.has(m)));
};

async function lire(url, { json = false, delai = 12000, jina = false } = {}) {
  const essais = jina ? [url, `https://r.jina.ai/${url}`] : [url];
  for (const u of essais) {
    try {
      const r = await fetch(u, { headers: { ...UA, ...(u.startsWith('https://r.jina.ai/') ? { 'X-Return-Format': 'html' } : {}) }, signal: AbortSignal.timeout(delai) });
      if (!r.ok) continue;
      return json ? await r.json() : await r.text();
    } catch { /* essai suivant */ }
  }
  return null;
}

/* ---------- 1. Wikipedia ---------- */
function infobox(wikitexte) {
  const debut = wikitexte.search(/\{\{\s*(infobox|infoboîte|fiche technique)/i);
  if (debut < 0) return '';
  let niveau = 0, i = debut;
  for (; i < wikitexte.length; i++) {
    if (wikitexte.startsWith('{{', i)) { niveau++; i++; } else if (wikitexte.startsWith('}}', i)) { niveau--; i++; if (!niveau) break; }
  }
  return wikitexte.slice(debut, i).split('\n').filter(l => /^\s*\|\s*[^=]+=\s*\S/.test(l))
    .map(l => l.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{[^{}]*\|([^{}|]*)\}\}/g, '$1').replace(/'''?|<br\s*\/?>/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(l => l.length < 220).slice(0, 45).join('\n');
}
export async function wikipedia(nom) {
  for (const langue of ['fr', 'en']) {
    const base = `https://${langue}.wikipedia.org/w/api.php?format=json&origin=*`;
    const s = await lire(`${base}&action=query&list=search&srlimit=4&srsearch=${encodeURIComponent(nom)}`, { json: true });
    const titres = (s?.query?.search || []).map(x => x.title);
    const titre = titres.filter(t => !autreVersion(nom, t)).map(t => [correspondance(nom, t), t]).sort((x, y) => y[0] - x[0]).find(x => x[0] >= 0.6)?.[1];
    if (!titre) continue;
    const p = await lire(`${base}&action=query&prop=extracts|pageimages|revisions&rvprop=content&rvslots=main&rvsection=0&explaintext=1&exchars=3500&piprop=thumbnail|name&pithumbsize=960&titles=${encodeURIComponent(titre)}`, { json: true });
    const page = Object.values(p?.query?.pages || {})[0];
    if (!page?.extract) continue;
    const wt = page.revisions?.[0]?.slots?.main?.['*'] || '';
    return { langue, titre, lien: `https://${langue}.wikipedia.org/wiki/${encodeURIComponent(titre.replace(/ /g, '_'))}`, texte: page.extract, infobox: infobox(wt),
      image: page.thumbnail?.source ? { url: page.thumbnail.source, fichier: page.pageimage } : null };
  }
  return null;
}
// Credit et licence d'une image de Wikimedia Commons (obligatoire pour l'afficher)
export async function creditCommons(fichier) {
  if (!fichier) return null;
  const j = await lire(`https://commons.wikimedia.org/w/api.php?format=json&origin=*&action=query&prop=imageinfo&iiprop=extmetadata|url&titles=${encodeURIComponent('File:' + fichier)}`, { json: true });
  const info = Object.values(j?.query?.pages || {})[0]?.imageinfo?.[0];
  const meta = info?.extmetadata || {};
  const licence = decoder(meta.LicenseShortName?.value || '');
  if (!licence) return null;
  return { credit: `${coupe(decoder(meta.Artist?.value || '') || 'Auteur inconnu', 80)} — ${licence}, via Wikimedia Commons`, lien: info.descriptionurl };
}

/* ---------- 2. GSMArena (smartphones, tablettes, montres) ---------- */
export async function gsmarena(nom) {
  const html = await lire(`https://www.gsmarena.com/results.php3?sQuickSearch=yes&sName=${encodeURIComponent(nom.replace(/\b(apple|5g)\b/gi, '').trim())}`, { jina: true });
  if (!html) return null;
  const liens = [...html.matchAll(/<a href="([a-z0-9_]+-\d+\.php)"[^>]*>[\s\S]*?<strong>(?:<span>)?([\s\S]*?)<\/strong>/g)].map(m => ({ url: `https://www.gsmarena.com/${m[1]}`, titre: decoder(m[2]) }));
  const choix = liens.filter(l => !autreVersion(nom, l.titre)).map(l => [correspondance(nom.replace(/\b(apple|5g)\b/gi, ''), l.titre), l]).sort((x, y) => y[0] - x[0]).find(x => x[0] >= 0.75)?.[1];
  if (!choix) return null;
  const page = await lire(choix.url, { jina: true });
  if (!page) return null;
  const lignes = [];
  for (const table of page.split(/<table/i).slice(1)) {
    const section = decoder((table.match(/<th[^>]*>([\s\S]*?)<\/th>/) || [])[1]);
    for (const m of table.matchAll(/<td class="ttl">([\s\S]*?)<\/td>\s*<td class="nfo"[^>]*>([\s\S]*?)<\/td>/g)) {
      const t = decoder(m[1]), v = decoder(m[2]);
      if (v) lignes.push(`${section ? section + ' / ' : ''}${t && t !== '&nbsp;' ? t : ''} : ${v}`);
    }
  }
  if (lignes.length < 5) return null;
  return { titre: choix.titre, lien: choix.url, specs: coupe(lignes.join('\n'), 3500) };
}

/* ---------- 3. Presse (Google Actualites) ---------- */
export async function presse(nom) {
  const res = [];
  for (const [q, fr] of [[`"${nom}" test`, true], [`${nom} avis note`, true], [`"${nom}" review`, false]]) {
    const xml = await lire(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${fr ? 'fr' : 'en-US'}&gl=${fr ? 'FR' : 'US'}&ceid=${fr ? 'FR:fr' : 'US:en'}`);
    if (!xml) continue;
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const titre = decoder((m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
      const lien = decoder((m[1].match(/<link>([\s\S]*?)<\/link>/) || [])[1]);
      const source = decoder((m[1].match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1]);
      const date = decoder((m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1]);
      const court = titre.replace(/\s[-–]\s[^-–]+$/, '');
      if (titre && correspondance(nom, titre) >= 0.6 && !res.some(r => r.titre === court)) res.push({ titre: court, source, lien, date: date ? new Date(date).toISOString().slice(0, 10) : '' });
    }
    if (res.length >= 14) break;
  }
  return res.slice(0, 14);
}

/* ---------- 4. Recherche web Tavily (facultative) ---------- */
export async function tavily(cle, requete, n = 6, { pages = false } = {}) {
  if (!cle) return [];
  try {
    const r = await fetch('https://api.tavily.com/search', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cle}` },
      body: JSON.stringify({ query: requete, search_depth: 'basic', max_results: n, include_answer: false, ...(pages ? { include_raw_content: 'text' } : {}) }), signal: AbortSignal.timeout(20000)
    });
    if (!r.ok) return [];
    const j = await r.json();
    return (j.results || []).map(x => ({ titre: decoder(x.title), url: x.url, contenu: coupe(decoder(x.content), pages ? 1500 : 700), page: pages && typeof x.raw_content === 'string' ? x.raw_content : '' })).filter(x => x.url && x.contenu);
  } catch { return []; }
}

/* ---------- 5. Recherche web generale (assistant) : Tavily, sinon sources gratuites sans cle ---------- */
// Bing Actualites (flux RSS, liens directs vers les articles) + lecture des 2 premieres pages via le lecteur Jina,
// et le resume Wikipedia du sujet. Sert quand l'article du site ne contient pas la reponse.
export async function bingActualites(requete, { langue = 'fr', n = 8 } = {}) {
  const marche = langue === 'fr' ? 'fr-FR' : 'en-US';
  const xml = await lire(`https://www.bing.com/news/search?q=${encodeURIComponent(requete)}&format=rss&setmkt=${marche}&setlang=${langue}`);
  if (!xml) return [];
  const res = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1], champ = n => decoder((b.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)<\\/${n}>`)) || [])[1]);
    let lien = champ('link');
    const vrai = lien.match(/[?&]url=([^&]+)/); if (vrai) { try { lien = decodeURIComponent(vrai[1]); } catch { /* lien Bing */ } }
    const image = champ('News:Image');
    res.push({ titre: champ('title'), url: lien, contenu: champ('description'), media: champ('News:Source'), date: champ('pubDate'), image: image ? image.replace(/^http:/, 'https:') : '' });
    if (res.length >= n) break;
  }
  return res.filter(x => x.titre && /^https?:/.test(x.url));
}
export async function lirePageTexte(url, max = 2500) {
  try {
    const r = await fetch(`https://r.jina.ai/${url}`, { headers: { ...UA, 'X-Return-Format': 'text' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return '';
    return coupe((await r.text()).replace(/\s+/g, ' '), max);
  } catch { return ''; }
}
async function resumeWikipedia(requete) {
  for (const langue of ['fr', 'en']) {
    const s = await lire(`https://${langue}.wikipedia.org/w/api.php?format=json&origin=*&action=query&list=search&srlimit=1&srsearch=${encodeURIComponent(requete)}`, { json: true });
    const titre = s?.query?.search?.[0]?.title; if (!titre) continue;
    const p = await lire(`https://${langue}.wikipedia.org/w/api.php?format=json&origin=*&action=query&prop=extracts&exintro=1&explaintext=1&exchars=1500&titles=${encodeURIComponent(titre)}`, { json: true });
    const page = Object.values(p?.query?.pages || {})[0];
    if (page?.extract) return { titre: `${titre} — Wikipédia`, url: `https://${langue}.wikipedia.org/wiki/${encodeURIComponent(titre.replace(/ /g, '_'))}`, contenu: coupe(page.extract, 1500) };
  }
  return null;
}
export async function rechercheWeb(requetes, { tavilyCle = '', n = 8 } = {}) {
  const liste = (Array.isArray(requetes) ? requetes : [requetes]).filter(Boolean).slice(0, 3);
  let res = [];
  for (const q of liste) res.push(...await tavily(tavilyCle, q, 5));
  if (res.length < 3) {
    const [actus, wiki] = await Promise.all([Promise.all(liste.map(q => bingActualites(q, { n: 5 }))).then(t => t.flat()), resumeWikipedia(liste[0])]);
    const uniques = actus.filter((x, i, t) => t.findIndex(y => y.url === x.url) === i);
    const pages = await Promise.all(uniques.slice(0, 2).map(x => lirePageTexte(x.url)));
    uniques.forEach((x, i) => { if (pages[i] && pages[i].length > 300) x.contenu = pages[i]; });
    res.push(...uniques.map(x => ({ titre: x.titre, url: x.url, contenu: coupe(x.contenu, 2500) })));
    if (wiki) res.push(wiki);
  }
  return res.filter((x, i, t) => x.contenu && t.findIndex(y => y.url === x.url) === i).slice(0, n);
}

/* ---------- Lecture d'une page entière ---------- */
// Une fiche technique tient souvent sur une seule page, mais noyée dans les menus, les avis et la publicité.
// On garde les passages où les caractéristiques cherchées et les valeurs chiffrées sont les plus serrées.
const UNITES = /\d[\d\s.,]*\s?(mah|wh|hz|go|gb|to|tb|mpx|mp|megapixels?|pouces|inch|mm|cm|kg|g|w|kw|kwh|km|h|heures|nits|cd|db|lumens?|ghz|mhz|nm|l|litres?|ans|€|eur|px|pa|bar|%|"|″)(?![a-z])/gi;
export function passagesUtiles(page, specs, nom, max = 3600) {
  const lignes = String(page || '').replace(/\r/g, '').split(/\n+|(?<=[.!?])\s+(?=[A-ZÉÈ])/).map(l => l.replace(/\s+/g, ' ').trim()).filter((l, i, t) => l.length > 1 && l !== t[i - 1]);
  if (!lignes.length) return '';
  const cles = [...new Set(specs.flatMap(x => mots(x.nom)).filter(m => m.length > 3 && !['jour', 'mises', 'promises', 'taille', 'type', 'nombre', 'annoncee', 'annonce', 'date', 'maximale'].includes(m)))], modele = mots(nom).filter(m => /\d/.test(m));
  const points = lignes.map(l => { const t = sansAccents(l); return Math.min(6, (t.match(UNITES) || []).length * 1.5 + cles.filter(c => t.includes(c)).length) + (modele.length && modele.every(m => t.includes(m)) ? 1 : 0); });
  // fenêtre glissante : une valeur est souvent sur la ligne qui suit son nom
  const lisse = points.map((_, i) => points.slice(Math.max(0, i - 2), i + 3).reduce((a, b) => a + b, 0));
  const pris = new Set(); let n = 0;
  for (const i of lisse.map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).filter(x => x[0] > 1.5).map(x => x[1])) {
    for (let k = Math.max(0, i - 1); k <= Math.min(lignes.length - 1, i + 1); k++) if (!pris.has(k)) { const t = Math.min(lignes[k].length, 400); if (n + t > max) return ranger(); pris.add(k); n += t + 1; }
  }
  return ranger();
  function ranger() { return [...pris].sort((a, b) => a - b).map(k => lignes[k].slice(0, 400)).join('\n'); }
}
const hote = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'Web'; } };
// Cherche des fiches techniques, lit les pages en entier, et garde celles qui parlent du bon modèle
// Recherche web sans clé : le flux RSS des résultats Bing (titres, liens directs, extraits). Sert quand le quota Tavily est épuisé.
export async function bingWeb(requete, n = 8) {
  const xml = await lire(`https://www.bing.com/search?q=${encodeURIComponent(requete)}&format=rss&setmkt=fr-FR&setlang=fr`);
  const res = [];
  for (const m of String(xml || '').matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const champ = c => decoder((m[1].match(new RegExp(`<${c}>([\\s\\S]*?)<\\/${c}>`)) || [])[1]);
    const url = champ('link'); if (/^https?:/.test(url)) res.push({ titre: champ('title'), url, contenu: champ('description'), page: '' });
    if (res.length >= n) break;
  }
  return res;
}
async function pagesTechniques(cle, requete, nom, specs, n = 5) {
  let l = cle ? await tavily(cle, requete, n + 2, { pages: true }) : [];
  if (!cle) l = await bingWeb(requete);   // secours modeste : ses résultats sont souvent hors sujet, le tri ci-dessous les écarte
  const bonnes = l.filter(x => correspondance(nom, `${x.titre} ${x.url.replace(/[-_/]+/g, ' ')}`) >= 0.6 || correspondance(nom, x.contenu) >= 0.99).slice(0, n);
  const res = await Promise.all(bonnes.map(async (x, i) => {
    const page = x.page.length > 600 ? x.page : i < 3 ? await lirePageTexte(x.url, 40000) : '';
    const utile = passagesUtiles(page, specs, nom);
    return { titre: x.titre, url: x.url, contenu: utile.length > x.contenu.length ? utile : x.contenu };
  }));
  return res.sort((a, b) => (b.contenu.match(UNITES) || []).length - (a.contenu.match(UNITES) || []).length);
}

/* ---------- Dossier complet ---------- */
export async function enqueter(nom, idCategorie, { tavilyCle = '', avecTavily = true, etape = () => {} } = {}) {
  const cat = categorie(idCategorie);
  const mobile = ['smartphone', 'tablette', 'montre'].includes(idCategorie);
  etape(`Recherche de « ${nom} » : ${mobile ? 'GSMArena, ' : ''}Wikipédia et tests de la presse…`);
  const [wiki, gsm, articles] = await Promise.all([wikipedia(nom), mobile ? gsmarena(nom) : null, presse(nom)]);
  etape(`Trouvé : ${[gsm && 'fiche technique GSMArena', wiki && 'Wikipédia', articles.length && `${articles.length} article${articles.length > 1 ? 's' : ''} de presse`].filter(Boolean).join(', ') || 'peu de choses'}`);
  // Sans fiche GSMArena, on va lire de vraies fiches techniques en entier (une seule bonne page suffit souvent).
  const veutWeb = avecTavily && (!gsm || articles.length < 3);
  if (veutWeb) etape('Lecture des fiches techniques sur Internet…');
  const web = veutWeb
    ? await pagesTechniques(tavilyCle, `${nom} ${cat ? cat.singulier : ''} fiche technique complète caractéristiques prix`, nom, cat?.specs || []) : [];
  if (web.length) etape(`Fiches lues : ${[...new Set(web.map(w => hote(w.url)))].slice(0, 4).join(', ')}`);
  const sources = [
    ...(gsm ? [{ nom: 'GSMArena', titre: gsm.titre, url: gsm.lien }] : []),
    ...(wiki ? [{ nom: 'Wikipédia', titre: wiki.titre, url: wiki.lien }] : []),
    ...web.map(w => ({ nom: (() => { try { return new URL(w.url).hostname.replace(/^www\./, ''); } catch { return 'Web'; } })(), titre: w.titre, url: w.url })),
    ...articles.slice(0, 8).map(a => ({ nom: a.source || 'Presse', titre: a.titre, url: a.lien }))
  ].filter((x, i, t) => x.url && t.findIndex(y => y.url === x.url) === i);
  return { nom, categorie: idCategorie, wikipedia: wiki, gsmarena: gsm, presse: articles, web, sources, tavilyUtilise: !!tavilyCle && web.length > 0,
    richesse: (gsm ? 3 : 0) + (wiki ? (wiki.infobox.length > 300 ? 2 : 1) : 0) + Math.min(3, articles.length / 3) + Math.min(3, web.length / 2) };
}

/* ---------- Fiche normalisee par l'IA ---------- */
export function consigneFiche(cat) {
  return `Tu es l'expert produits de Radar Futur, un média high-tech français. Tu établis la fiche d'un produit de la catégorie « ${cat.nom} »
à partir d'un dossier de sources (fiches techniques, Wikipédia, titres de tests de la presse, extraits du web). Tu n'as pas eu le produit en main.
RÈGLES :
- "specs" : remplis UNIQUEMENT les caractéristiques présentes dans les sources ; sinon null. Valeurs "nombre" : un nombre seul dans l'unité demandée
  (convertis si besoin : 6,7" -> 6.7 ; 1,2 kg -> 1.2 ; 5 000 mAh -> 5000). Valeurs "oui" : true ou false. Valeurs "texte" : court (moins de 60 caractères).
- "prix" : prix de lancement en France en euros si connu (nombre), sinon null. "sortie" : "AAAA-MM" si connue.
- "notes" : une note sur 10 (une décimale) par critère, justifiée par les caractéristiques et l'avis de la presse, en comparant aux produits actuels
  de la même catégorie. Note null si les sources ne permettent pas de juger ce critère. Sois exigeant : 9+ = parmi les meilleurs du marché.
- "notesPresse" : seulement les notes EXPLICITES trouvées dans les sources (ex. « 8/10 », « 4,5/5 », « 17/20 »), avec le média.
- "officiel" : true si la marque a elle-même présenté ce modèle précis ; false si les sources n'en parlent que par des rumeurs, des fuites ou des attentes ; null si on ne peut pas savoir.
- Lis TOUTES les pages fournies : une valeur absente d'une source est souvent dans une autre. Ne laisse null que ce qui n'est écrit nulle part.
- Si le dossier parle d'un AUTRE modèle (génération différente, autre taille), ne reprends pas ses caractéristiques.
Caractéristiques attendues (clé : nom [type, unité]) :
${cat.specs.map(s => `${s.cle} : ${s.nom} [${s.type}${s.unite ? ', ' + s.unite : ''}]`).join('\n')}
Critères à noter (clé : nom) : ${cat.criteres.map(c => `${c.cle} : ${c.nom}`).join(' ; ')}
Réponds en JSON : {"nom":"nom commercial exact","marque":"","gamme":"entrée de gamme|milieu de gamme|haut de gamme","resume":"2 phrases","specs":{},"notes":{},"notesPresse":[{"media":"","note":"8/10"}],"pointsForts":["3 à 5"],"pointsFaibles":["2 à 4"],"pourQui":"une phrase","verdict":"2 phrases","officiel":true}`;
}

export function texteDossier(d, max = 9000) {
  const parts = [`PRODUIT CHERCHÉ : ${d.nom}`];
  if (d.gsmarena) parts.push(`FICHE TECHNIQUE (GSMArena, ${d.gsmarena.titre}) :\n${d.gsmarena.specs}`);
  if (d.web?.length) parts.push(`FICHES ET PAGES WEB :\n${d.web.map(w => `- ${w.titre} (${w.url}) : ${w.contenu}`).join('\n')}`);
  if (d.wikipedia) parts.push(`WIKIPÉDIA (${d.wikipedia.titre}) :\n${d.wikipedia.infobox ? 'Infobox :\n' + d.wikipedia.infobox + '\n' : ''}${coupe(d.wikipedia.texte, d.web?.length ? 1200 : 2200)}`);
  if (d.presse?.length) parts.push(`TITRES DE TESTS DE LA PRESSE :\n${d.presse.map(p => `- ${p.source ? p.source + ' : ' : ''}${p.titre}${p.date ? ' (' + p.date + ')' : ''}`).join('\n')}`);
  return coupe(parts.join('\n\n'), max);
}

const nombre10 = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? Math.max(0, Math.min(10, Math.round(x * 10) / 10)) : null; };
const enTexte = v => typeof v === 'string' ? v.trim() : v && typeof v === 'object' ? String(v.texte || v.nom || Object.values(v).find(x => typeof x === 'string') || '') : (v === undefined || v === null ? '' : String(v));
// Convertit « 8/10 », « 4,5/5 », « 17/20 », « 85 % » en note sur 10
export function noteSur10(texte) {
  const t = String(texte || '').replace(',', '.');
  let m = t.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+)/);
  if (m && +m[2] > 0 && +m[1] <= +m[2]) return Math.round(+m[1] / +m[2] * 100) / 10;
  m = t.match(/(\d+(?:\.\d+)?)\s*%/);
  return m && +m[1] <= 100 ? Math.round(+m[1]) / 10 : null;
}

// Fiabilité mesurée, pas déclarée par l'IA : la part des caractéristiques réellement trouvées
export function mesurer(cat, specs) {
  const total = cat.specs.length, trouvees = cat.specs.filter(x => specs[x.cle] !== undefined).length, part = trouvees / total;
  return { trouvees, attendues: total, confiance: part >= .75 ? 'élevée' : part >= .45 ? 'moyenne' : 'faible' };
}

export function nettoyerFicheProduit(r, cat, dossier) {
  const specs = {};
  for (const s of cat.specs) {
    let v = r?.specs?.[s.cle];
    if (v === undefined || v === null || v === '' || /non (précisé|communiqué|disponible)|inconnu|n\/a/i.test(String(v))) continue;
    if (s.type === 'nombre') { const x = parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); if (!isFinite(x)) { const t = enTexte(v); if (t) specs[s.cle] = t.slice(0, 60); continue; } v = x; }
    else if (s.type === 'oui') v = v === true || /^(oui|yes|true)/i.test(String(v)) ? true : v === false || /^(non|no|false)/i.test(String(v)) ? false : enTexte(v).slice(0, 60);
    else v = enTexte(v).slice(0, 80);
    if (v !== '') specs[s.cle] = v;
  }
  if (specs.prix === undefined && isFinite(parseFloat(r?.prix))) specs.prix = parseFloat(r.prix);
  if (specs.sortie === undefined && r?.sortie) specs.sortie = enTexte(r.sortie).slice(0, 10);
  // « AAAA-MM » recopié du modèle de réponse passait pour une date (et le produit pour « pas encore sorti »)
  if (specs.sortie !== undefined) { const m = String(specs.sortie).match(/^20\d{2}(-(0[1-9]|1[0-2]))?/); if (m) specs.sortie = m[0]; else delete specs.sortie; }
  const notes = {};
  for (const c of cat.criteres) { const n = nombre10(r?.notes?.[c.cle]); if (n !== null) notes[c.cle] = n; }
  const notesPresse = (Array.isArray(r?.notesPresse) ? r.notesPresse : []).filter(x => x && x.media && x.note).map(x => ({ media: enTexte(x.media).slice(0, 40), note: enTexte(x.note).slice(0, 12), sur10: noteSur10(x.note) })).filter(x => x.sur10 !== null).slice(0, 8);
  const moyennePresse = notesPresse.length ? Math.round(notesPresse.reduce((s, x) => s + x.sur10, 0) / notesPresse.length * 10) / 10 : null;
  const noteCriteres = noteGlobale(cat, notes);
  // La note de la presse compte pour moitie quand elle existe : ce sont de vrais tests
  const note = noteCriteres === null ? moyennePresse : moyennePresse === null ? noteCriteres : Math.round((noteCriteres + moyennePresse) / 2 * 10) / 10;
  const liste = v => (Array.isArray(v) ? v : []).map(enTexte).filter(Boolean).map(x => x.slice(0, 160)).slice(0, 6);
  return {
    id: identifiantProduit(enTexte(r?.nom) || dossier.nom), nom: enTexte(r?.nom).slice(0, 90) || dossier.nom, marque: enTexte(r?.marque).slice(0, 40), categorie: cat.id,
    gamme: /entr/i.test(r?.gamme) ? 'entrée de gamme' : /haut/i.test(r?.gamme) ? 'haut de gamme' : /milieu|moyen/i.test(r?.gamme) ? 'milieu de gamme' : '',
    resume: enTexte(r?.resume).slice(0, 400), specs, notes, note, noteCriteres, notesPresse, moyennePresse,
    pointsForts: liste(r?.pointsForts), pointsFaibles: liste(r?.pointsFaibles), pourQui: enTexte(r?.pourQui).slice(0, 300), verdict: enTexte(r?.verdict).slice(0, 500),
    ...mesurer(cat, specs), manquants: cat.specs.filter(x => specs[x.cle] === undefined).map(x => x.nom), ...(typeof r?.officiel === 'boolean' ? { officiel: r.officiel } : {}),
    sources: dossier.sources.slice(0, 12), majLe: new Date().toISOString()
  };
}

/* ---------- Prix et date de sortie : deux sites différents doivent dire la même chose ---------- */
// L'IA relève seulement ce que chaque page écrit. C'est ce code qui compte les voix, pas elle.
export function departager(releves, proche) {
  const groupes = [];
  for (const r of releves) { const g = groupes.find(x => proche(x[0].valeur, r.valeur)); if (g) g.push(r); else groupes.push([r]); }
  const voix = g => new Set(g.map(x => x.site)).size;
  groupes.sort((a, b) => voix(b) - voix(a));
  if (!groupes.length || (groupes[1] && voix(groupes[0]) === voix(groupes[1]))) return null;   // rien, ou autant de voix de chaque côté
  return { valeur: groupes[0][0].valeur, sites: [...new Set(groupes[0].map(x => x.site))], sur: voix(groupes[0]) >= 2 };
}
async function recouper(fiche, nom, dossier, demander, options, etape) {
  etape('Je vérifie le prix et la date sur plusieurs sites');
  const cherche = [{ cle: 'prix', nom: 'prix de lancement euros' }, { cle: 'sortie', nom: 'date de sortie disponible annonce' }];
  const pages = [...await pagesTechniques(options.tavilyCle, `${nom} date de sortie prix de lancement euros`, nom, cherche, 6).catch(() => []), ...(dossier.web || [])].filter((x, i, t) => t.findIndex(y => y.url === x.url) === i).slice(0, 9);
  if (dossier.wikipedia) pages.push({ url: dossier.wikipedia.lien, contenu: `${dossier.wikipedia.infobox}\n${coupe(dossier.wikipedia.texte, 900)}` });
  if (!pages.length) return;
  const r = await demander(`On te donne des pages web numérotées sur « ${nom} ». Pour CHAQUE page, relève uniquement ce qui y est écrit, pour CE modèle exact :
- "prix" : le prix officiel de lancement en France, en euros (nombre), jamais une promotion, un prix d'occasion ni un prix en dollars ; sinon null ;
- "sortie" : le mois de mise en vente (« AAAA-MM »), jamais la date de l'article ni celle d'un autre modèle ; sinon null.
N'utilise pas tes connaissances. Réponds en JSON : {"pages":[{"n":0,"prix":null,"sortie":null}]}`, pages.map((p, i) => `[${i}] ${hote(p.url)}\n${coupe(p.contenu, 1500)}`).join('\n\n'), 600);
  const l = (Array.isArray(r?.pages) ? r.pages : []).filter(x => pages[x?.n]).map(x => ({ ...x, site: hote(pages[x.n].url) }));
  const prix = departager(l.map(x => ({ valeur: parseFloat(x.prix), site: x.site })).filter(x => x.valeur > 5), (a, b) => Math.abs(a - b) <= Math.max(1, a * 0.02));
  const sortie = departager(l.filter(x => /^20\d{2}-(0[1-9]|1[0-2])$/.test(x.sortie)).map(x => ({ valeur: x.sortie, site: x.site })), (a, b) => a === b);
  fiche.confirme = {};
  // deux sites d'accord : leur valeur remplace celle de l'IA. Un seul : on remplit une case vide, et le site dit « à confirmer ».
  for (const [cle, v] of [['prix', prix], ['sortie', sortie]]) {
    if (v?.sur) { fiche.specs[cle] = v.valeur; fiche.confirme[cle] = v.sites.slice(0, 4); }
    else if (v && fiche.specs[cle] === undefined) fiche.specs[cle] = v.valeur;
  }
}

// Enquete + fiche en une fois. demander(systeme, utilisateur, maxTokens) -> objet JSON (fourni par le robot ou l'assistant)
export async function ficheComplete(nom, idCategorie, demander, options = {}) {
  const cat = categorie(idCategorie);
  if (!cat) throw new Error('Catégorie inconnue');
  const dossier = await enqueter(nom, idCategorie, options);
  if (dossier.richesse < 1) throw new Error(`Je n'ai trouvé presque aucune information fiable sur « ${nom} ». Vérifiez le nom exact du modèle.`);
  const etape = options.etape || (() => {});
  etape('L’IA lit les sources et note chaque critère…');
  let r = await demander(consigneFiche(cat), texteDossier(dossier, options.max || 9000), 1800);
  let fiche = nettoyerFicheProduit(r, cat, dossier);
  // Il reste des cases vides : on cherche précisément celles-là, dans d'autres pages, et on complète sans rien effacer
  const vides = () => cat.specs.filter(x => fiche.specs[x.cle] === undefined);
  if (vides().length > Math.max(1, cat.specs.length * 0.12)) {
    const manque = vides();
    etape(`Il manque ${manque.length} caractéristiques (${manque.slice(0, 3).map(x => x.nom.toLowerCase()).join(', ')}${manque.length > 3 ? '…' : ''}) : je les cherche ailleurs`);
    const vues = new Set((dossier.web || []).map(w => w.url));
    const plus = (await pagesTechniques(options.tavilyCle, `${nom} ${manque.slice(0, 7).map(x => x.nom).join(' ')} specifications`, nom, manque, 5).catch(() => [])).filter(w => !vues.has(w.url));
    if (plus.length) {
      dossier.tavilyUtilise = !!options.tavilyCle;
      dossier.sources.unshift(...plus.map(w => ({ nom: hote(w.url), titre: w.titre, url: w.url })).filter(x => !dossier.sources.some(y => y.url === x.url)));
      const consigne = `Tu complètes la fiche technique de « ${nom} » (${cat.singulier}) à partir de pages web. Ne donne QUE les valeurs écrites dans ces pages pour CE modèle exact, sinon null. N'invente rien.
Caractéristiques cherchées (clé : nom [type, unité]) :\n${manque.map(x => `${x.cle} : ${x.nom} [${x.type}${x.unite ? ', ' + x.unite : ''}]`).join('\n')}
Valeurs "nombre" : un nombre seul dans l'unité demandée. "prix" : prix de lancement en France en euros. "sortie" : "AAAA-MM".
Réponds en JSON : {"specs":{}}`;
      const r2 = await demander(consigne, texteDossier({ nom, web: plus }, options.max || 9000), 700).catch(() => null);
      if (r2) { const f2 = nettoyerFicheProduit({ specs: r2.specs || r2 }, cat, dossier); fiche.specs = { ...f2.specs, ...fiche.specs }; }
    }
  }
  await recouper(fiche, nom, dossier, demander, options, etape).catch(() => {});
  Object.assign(fiche, mesurer(cat, fiche.specs), { manquants: vides().map(x => x.nom), sources: dossier.sources.slice(0, 12) });
  // Photo libre de droits de Wikipedia (avec son credit)
  if (dossier.wikipedia?.image && correspondance(nom, dossier.wikipedia.titre) >= 0.75) {
    const c = await creditCommons(dossier.wikipedia.image.fichier).catch(() => null);
    if (c) fiche.image = { url: dossier.wikipedia.image.url, ...c };
  }
  fiche.tavily = dossier.tavilyUtilise;
  return fiche;
}

// Categorie d'un produit : mots-cles d'abord, sinon l'IA tranche parmi la liste
export async function trouverCategorie(nom, demander) {
  const devine = devinerCategorie(nom);
  if (devine) return devine;
  const r = await demander(`Classe ce produit high-tech dans UNE de ces catégories (réponds par l'id) : ${CATEGORIES.map(c => `${c.id} (${c.nom})`).join(', ')}.
Si ce n'est pas un produit high-tech de ces catégories, réponds "aucune". Réponds en JSON : {"categorie":"id"}`, nom, 60);
  return categorie(r?.categorie)?.id || '';
}
