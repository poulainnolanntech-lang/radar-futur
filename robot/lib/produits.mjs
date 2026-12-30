// TESTS ET COMPARATIFS ECRITS PAR L'IA
// 0. Les tests et comparatifs publies par les medias (reperes dans les flux RSS) sont repris et redaction propre,
//    en citant le media : la note des testeurs est affichee comme telle.
// 1. Les produits cites dans les articles publies forment un catalogue (site/data/produits.json).
// 2. Pour un produit nouveau, l'IA rassemble ce qui est publie sur Internet (tests de la presse, fiche technique
//    Wikipedia, articles du site) et redige une fiche notee. Elle ne pretend jamais avoir eu le produit en main.
// 3. Quand deux produits de la meme categorie et de la meme gamme ont une fiche, l'IA ecrit un comparatif.
//    Elle propose aussi des rivaux pour un produit nouveau : ils recoivent leur fiche, puis un comparatif.
import { lireFlux } from './rss.mjs';
import { appelerEtage } from './ia.mjs';
import { identifiant } from './texte.mjs';
import { lirePage } from './page.mjs';

const AGENT = { 'User-Agent': 'Mozilla/5.0 (RadarFuturBot)' };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const cleProduit = nom => norm(nom);
// On ne note que ce qu'on peut acheter : ni canon, ni centrale, ni robot de chirurgie, ni logiciel d'IA
export const HORS_SUJET = /artillerie|militaire|\barme|missile|blind[ée]|chirurgical|agent d.intelligence|^intelligence artificielle$|assistant vocal|satellite|fus[ée]e/i;
export const testUtile = t => !HORS_SUJET.test(t.categorie || '');
// « BMW i3 » et « BMW i3 50 xDrive », « iPhone Duo » et « Apple iPhone Duo » : le même objet, il n'y a rien à comparer
const VERSIONS = /^(pro|max|plus|ultra|mini|air|fe|lite|se|edge|evo|slim|note|neo|gt|turbo|xl|fold|flip|duo|classic|studio|touring|e|s|x|t|c|ti|super)$/, MARQUES = /^(apple|samsung|google|xiaomi|sony|lg|philips|mcmurtry|asus|hp|dell|msi|microsoft|nintendo|bose|jbl)$/;
export function memeObjet(a, b) {
  const m = n => norm(String(n).replace(/\([^)]*\)/g, ' ').replace(/\+/g, ' plus ')).split(' ').filter(x => x && !MARQUES.test(x)), A = m(a), B = m(b), [p, g] = A.length <= B.length ? [A, B] : [B, A];
  const mq = n => norm(n).split(' ').find(x => MARQUES.test(x)); if (mq(a) && mq(b) && mq(a) !== mq(b)) return false;
  if (!p.length || p[0] !== g[0] || !p.every(x => g.includes(x))) return false;
  const enPlus = g.filter(x => !p.includes(x)); return !enPlus.some(x => VERSIONS.test(x)) && (!enPlus.some(x => /^\d/.test(x)) || p.some(x => /\d/.test(x)));
}
export const comparatifsUtiles = liste => {
  const vus = new Set();
  return [...liste].reverse().filter(c => {
    if (HORS_SUJET.test(c.categorie || '') || /lui-m[êe]me|elle-m[êe]me|\(variante\)|improbable|la piste contre la route/i.test(`${c.titre} ${c.intro || ''}`)) return false;
    if (c.produitA && memeObjet(c.produitA, c.produitB)) return false;
    if (Array.isArray(c.produits)) { const p = c.produits.filter((x, i) => !c.produits.slice(0, i).some(y => memeObjet(x.nom, y.nom))); if (p.length < 2) return false; }
    const n = c.produitA ? [c.produitA, c.produitB] : (c.produits || []).map(p => p.nom), k = n.map(x => norm(x).replace(/\b(apple|samsung|50|xdrive|serie)\b/g, '').replace(/\s+/g, ' ').trim()).sort().join('|');
    if (vus.has(k)) return false; vus.add(k); return true;
  }).reverse();
};

async function json(url) {
  const r = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(12000) });
  return r.ok ? r.json() : null;
}

// Tests et avis publies par la presse (titres et resumes de Google Actualites)
async function presse(nom) {
  const res = [];
  for (const q of [`${nom} test`, `${nom} avis`, `${nom} review`]) {
    try {
      const fr = !/review/.test(q);
      const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${fr ? 'fr' : 'en-US'}&gl=${fr ? 'FR' : 'US'}&ceid=${fr ? 'FR:fr' : 'US:en'}`, { headers: AGENT, signal: AbortSignal.timeout(12000) });
      if (!r.ok) continue;
      for (const it of lireFlux(await r.text()).slice(0, 8)) {
        const m = it.titre.match(/^(.*)\s+-\s+([^-]{2,60})$/);
        res.push({ titre: m ? m[1] : it.titre, media: m ? m[2] : '', lien: it.lien, extrait: String(it.extrait || '').slice(0, 300) });
      }
    } catch { /* recherche suivante */ }
  }
  const mots = norm(nom).split(' ').filter(m => m.length > 1);
  return res.filter((x, i) => res.findIndex(y => y.titre === x.titre) === i && mots.filter(m => norm(x.titre).includes(m)).length >= Math.min(2, mots.length)).slice(0, 14);
}

// Fiche technique : resume de l'article Wikipedia (francais, sinon anglais)
async function wikipedia(nom) {
  for (const langue of ['fr', 'en']) {
    try {
      const s = await json(`https://${langue}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(nom)}&srlimit=1&format=json&origin=*`);
      const titre = s?.query?.search?.[0]?.title;
      if (!titre || !norm(titre).includes(norm(nom).split(' ').slice(-1)[0])) continue;
      const e = await json(`https://${langue}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exchars=3500&titles=${encodeURIComponent(titre)}&format=json&origin=*`);
      const page = Object.values(e?.query?.pages || {})[0];
      if (page?.extract) return { titre, langue, lien: `https://${langue}.wikipedia.org/wiki/${encodeURIComponent(titre.replace(/ /g, '_'))}`, texte: page.extract };
    } catch { /* langue suivante */ }
  }
  return null;
}

// « 8/10 », « 4/5 », « 4,5 sur 5 », « 85/100 », « 17/20 » -> note sur 10
export function noteSur10(t) {
  const m = String(t || '').replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(?:\/|sur)\s*(5|10|20|100)\b/);
  if (!m) return null;
  const v = Number(m[1]) / Number(m[2]) * 10;
  return v >= 0 && v <= 10 ? Math.round(v * 10) / 10 : null;
}

// Textes complets des tests/comparatifs de la presse deja reperes (liens directs vers les sites des medias)
async function pagesPresse(liens = [], max = 3) {
  const res = [];
  for (const l of liens.slice(0, max)) {
    const p = await lirePage(l.url).catch(() => null);
    if (p?.texte) res.push({ media: l.media, titre: l.titre, url: l.url, texte: p.texte.slice(0, 5000) });
  }
  return res;
}

// Repere, parmi les titres des flux, les tests et comparatifs publies par les medias
export async function reperesPresse(items, reglages) {
  const candidats = items.filter(a => /(^|\s)(test|review|on a test[ée]|prise en main|essai)\b|\bvs\.?\b|comparatif|face[ -]à[ -]face|lequel choisir|ou\s.+\s\?$/i.test(a.titre)).slice(0, 24);
  if (!candidats.length) return [];
  const systeme = `On te donne des titres d'articles de médias high-tech. Pour chacun, dis s'il s'agit :
- d'un TEST d'un produit high-tech précis ("test"),
- d'un COMPARATIF entre deux produits high-tech précis ("comparatif"),
- ou d'autre chose ("autre" : bon plan, actualité, guide général, jeu vidéo, film...).
Donne les noms exacts et complets des produits, leur catégorie (en français, au singulier) et leur gamme (entrée de gamme, milieu de gamme, haut de gamme).
Réponds en JSON : {"reperes":[{"i":0,"type":"test|comparatif|autre","produits":[""],"categorie":"","gamme":""}]}`;
  const r = await appelerEtage(reglages, 'outil', systeme, JSON.stringify(candidats.map((a, i) => ({ i, titre: a.titre }))), 1500);
  return (r?.reperes || []).filter(x => x && (x.type === 'test' || x.type === 'comparatif') && Array.isArray(x.produits) && x.produits.length >= (x.type === 'comparatif' ? 2 : 1) && candidats[x.i])
    .map(x => ({ type: x.type, produits: x.produits.slice(0, 2).map(String), categorie: String(x.categorie || ''), gamme: String(x.gamme || ''),
      lien: { media: candidats[x.i].source?.nom || '', titre: candidats[x.i].titre, url: candidats[x.i].lien } }));
}

const REGLES = `Tu es le rédacteur des TESTS de Radar Futur, un média high-tech francophone.
Tu n'as PAS eu le produit en main : tu notes à partir des informations fournies, qui viennent de plusieurs sources (tests et articles complets de médias, titres et résumés de la presse, fiche technique, articles du site). Croise-les : une caractéristique confirmée par plusieurs sources est plus sûre.
Règles absolues : n'invente aucune caractéristique, aucun chiffre, aucun prix. Si une information manque, écris "non précisé".
Écris en français avec tes propres mots, sans recopier les phrases des sources. Ton clair, honnête, sans publicité.
Si les informations sont trop maigres pour noter sérieusement (moins de deux sources utiles), réponds {"insuffisant": true}.`;

// Sources variees pour un produit : tests de la presse reperes, articles des medias qui en parlent dans nos flux,
// articles d'origine de nos propres articles, puis titres et resumes trouves sur Google Actualites, et Wikipedia.
export async function ficheProduit(produit, articlesSite, reglages, autresLiens = []) {
  const liens = [...(produit.liensPresse || []), ...autresLiens];
  const uniques = liens.filter((l, i) => l && l.url && liens.findIndex(x => x.url === l.url) === i);
  const [avis, wiki, testsPresse] = await Promise.all([presse(produit.nom), wikipedia(produit.nom), pagesPresse(uniques, 5)]);
  const contexte = {
    produit: { nom: produit.nom, marque: produit.marque, categorie: produit.categorie, gamme: produit.gamme },
    articlesDuSite: articlesSite.slice(0, 3).map(a => ({ titre: a.titre, resume: a.resume, corps: (a.corps || []).join(' ').slice(0, 1500) })),
    articlesEtTestsComplets: testsPresse, presse: avis, ficheTechnique: wiki ? wiki.texte.slice(0, 3500) : null
  };
  const diag = `presse ${avis.length}, tests complets ${testsPresse.length}, Wikipédia ${wiki ? 'oui' : 'non'}, articles ${articlesSite.length}`;
  if (testsPresse.length * 2 + avis.length + (wiki ? 2 : 0) + articlesSite.length < 3) return { insuffisant: true, diag };
  const systeme = `${REGLES}
Rédige la fiche notée du produit. Critères adaptés à sa catégorie (ex. smartphone : design, écran, performances, photo, autonomie, rapport qualité-prix ; voiture électrique : autonomie, recharge, confort, technologies, prix).
Les notes vont de 0 à 10 (une décimale). La note globale résume les critères et tient compte des notes de la presse.
"notesPresse" : TOUTES les notes explicitement données par des testeurs (médias) dans les informations fournies (ex. "8/10", "4/5"), avec le nom du média. N'en invente aucune.
"noteGlobale" : TA propre note, justifiée par les critères (elle sert seulement si aucun testeur n'a noté le produit).
"rivaux" : 1 ou 2 produits concurrents directs, de la même catégorie et de la même gamme, sortis récemment (noms exacts complets).
Réponds en JSON : {"titre":"","resume":"2 ou 3 phrases","noteGlobale":0,"criteres":[{"nom":"","note":0,"commentaire":""}],"pointsForts":[""],"pointsFaibles":[""],"caracteristiques":[{"nom":"","valeur":""}],"prixIndicatif":"","pourQui":"","verdict":"","notesPresse":[{"media":"","note":""}],"rivaux":[""]}`;
  const r = await appelerEtage(reglages, 'fort', systeme, JSON.stringify(contexte), 3500);
  if (!r || r.insuffisant || !Number.isFinite(Number(r.noteGlobale))) return { insuffisant: true, diag: diag + ' (jugé insuffisant par l’IA)' };
  const notesPresse = (r.notesPresse || []).filter(n => n && n.media && n.note && noteSur10(n.note) !== null).slice(0, 8);
  const moyenne = notesPresse.length ? Math.round(notesPresse.reduce((t, n) => t + noteSur10(n.note), 0) / notesPresse.length * 10) / 10 : null;
  const sources = [
    ...testsPresse.map(t => ({ nom: t.media || 'Presse', titre: t.titre, url: t.url, test: true })),
    ...articlesSite.slice(0, 3).map(a => ({ nom: 'Radar Futur', titre: a.titre, url: `#/article/${a.id}` })),
    ...(wiki ? [{ nom: `Wikipédia (${wiki.langue})`, titre: wiki.titre, url: wiki.lien }] : []),
    ...avis.slice(0, 8).map(a => ({ nom: a.media || 'Presse', titre: a.titre, url: a.lien }))
  ];
  const clamp = n => Math.max(0, Math.min(10, Math.round(Number(n) * 10) / 10));
  return {
    id: identifiant(`test:${cleProduit(produit.nom)}`), type: 'test', produit: produit.nom, marque: produit.marque || '', categorie: produit.categorie || 'non précisé', gamme: produit.gamme || '',
    titre: String(r.titre || `Fiche : ${produit.nom}`).slice(0, 120), resume: r.resume || '',
    // si de vrais testeurs ont note le produit, c'est leur moyenne qui est affichee ; sinon l'avis de l'IA
    origineNote: moyenne !== null ? 'testeurs' : 'ia', noteGlobale: moyenne !== null ? moyenne : clamp(r.noteGlobale), noteIA: clamp(r.noteGlobale),
    criteres: (r.criteres || []).filter(c => c && c.nom).slice(0, 8).map(c => ({ nom: c.nom, note: clamp(c.note), commentaire: c.commentaire || '' })),
    pointsForts: (r.pointsForts || []).filter(Boolean).slice(0, 6), pointsFaibles: (r.pointsFaibles || []).filter(Boolean).slice(0, 6),
    caracteristiques: (r.caracteristiques || []).filter(c => c && c.nom && c.valeur).slice(0, 16),
    prixIndicatif: r.prixIndicatif || 'non précisé', pourQui: r.pourQui || '', verdict: r.verdict || '',
    notesPresse,
    rivaux: (r.rivaux || []).filter(Boolean).slice(0, 2), articles: articlesSite.map(a => a.id), image: articlesSite.find(a => a.image)?.image || null,
    sources, date: new Date().toISOString()
  };
}

export async function comparatif(a, b, reglages, liensPresse = []) {
  // comparatifs deja publies par des medias : repris (pages completes) et recherches sur Internet
  const [pages, trouves] = await Promise.all([pagesPresse(liensPresse), presse(`${a.produit} vs ${b.produit}`).catch(() => [])]);
  const systeme = `Tu es le rédacteur des COMPARATIFS de Radar Futur, un média high-tech francophone.
Tu compares deux produits à partir de leurs fiches notées et, s'il y en a, des comparatifs déjà publiés par des médias (reprends leurs conclusions en les citant, avec tes propres mots).
Tu ne les as pas eus en main. N'invente rien : si une information manque, écris "non précisé".
Si les deux fiches parlent du même produit, ou de deux objets qu'aucun acheteur ne met en balance (un téléphone et un ordinateur, une citadine et une voiture de course), réponds seulement {"tableau":[]}.
Écris en français, clair et honnête. Pour chaque critère, désigne le gagnant ("a", "b" ou "egalite").
Réponds en JSON : {"titre":"","intro":"2 ou 3 phrases","tableau":[{"critere":"","a":"","b":"","gagnant":"a|b|egalite"}],"pourA":"pour qui choisir A","pourB":"pour qui choisir B","gagnant":"a|b|egalite","verdict":""}`;
  const fiche = f => ({ produit: f.produit, categorie: f.categorie, gamme: f.gamme, noteGlobale: f.noteGlobale, criteres: f.criteres, caracteristiques: f.caracteristiques, prixIndicatif: f.prixIndicatif, pointsForts: f.pointsForts, pointsFaibles: f.pointsFaibles });
  const r = await appelerEtage(reglages, 'fort', systeme, JSON.stringify({ a: fiche(a), b: fiche(b), comparatifsDeLaPresse: pages, autresArticles: trouves.slice(0, 8) }), 3000);
  const sourcesPresse = [...pages.map(p => ({ nom: p.media || 'Presse', titre: p.titre, url: p.url })), ...trouves.slice(0, 4).map(t => ({ nom: t.media || 'Presse', titre: t.titre, url: t.lien }))];
  if (!r || !Array.isArray(r.tableau) || !r.tableau.length) return null;
  return {
    id: identifiant(`comparatif:${[a.id, b.id].sort().join('|')}`), type: 'comparatif', a: a.id, b: b.id, produitA: a.produit, produitB: b.produit,
    categorie: a.categorie, titre: String(r.titre || `${a.produit} ou ${b.produit} ?`).slice(0, 120), intro: r.intro || '',
    tableau: r.tableau.filter(l => l && l.critere).slice(0, 16).map(l => ({ critere: l.critere, a: l.a || 'non précisé', b: l.b || 'non précisé', gagnant: ['a', 'b'].includes(l.gagnant) ? l.gagnant : 'egalite' })),
    pourA: r.pourA || '', pourB: r.pourB || '', gagnant: ['a', 'b'].includes(r.gagnant) ? r.gagnant : 'egalite', verdict: r.verdict || '',
    noteA: a.noteGlobale, noteB: b.noteGlobale, origine: pages.length ? 'presse' : 'ia', sources: sourcesPresse, imageA: a.image, imageB: b.image, date: new Date().toISOString()
  };
}

// Comparatif de groupe : tous les produits d'une meme categorie et d'une meme gamme qu'il est utile de comparer (pas de nombre fixe).
// L'IA ecarte ceux qui n'ont rien a faire dans le meme comparatif (usage ou prix trop differents).
export async function comparatifGroupe(fiches, reglages, cleFamille = '') {
  const systeme = `Tu es le rédacteur des COMPARATIFS de Radar Futur, un média high-tech francophone.
On te donne des produits de la même catégorie et de la même gamme, avec leurs fiches notées. Tu ne les as pas eus en main. N'invente rien : si une information manque, écris "non précisé".
1. "retenus" : les numéros (à partir de 0) des produits qu'il est VRAIMENT utile de comparer entre eux (même usage, prix proches, même public). Au moins 2. Aucun nombre maximum : garde-les tous s'ils sont comparables.
2. Compare les produits retenus. Pour chaque critère, "valeurs" donne la valeur de chaque produit retenu DANS L'ORDRE de "retenus", et "meilleur" est la position (à partir de 0) du meilleur dans "retenus", ou -1 en cas d'égalité.
"pourQui" : une phrase par produit retenu, dans le même ordre (« Pour ceux qui… »). "gagnant" : position du meilleur choix global dans "retenus".
Réponds en JSON : {"retenus":[0,1],"titre":"","intro":"2 ou 3 phrases","tableau":[{"critere":"","valeurs":[""],"meilleur":0}],"pourQui":[""],"gagnant":0,"verdict":""}`;
  const fiche = f => ({ produit: f.produit, noteGlobale: f.noteGlobale, criteres: f.criteres, caracteristiques: f.caracteristiques, prixIndicatif: f.prixIndicatif, pointsForts: f.pointsForts, pointsFaibles: f.pointsFaibles });
  const r = await appelerEtage(reglages, 'fort', systeme, JSON.stringify({ produits: fiches.map((f, i) => ({ numero: i, ...fiche(f) })) }), Math.min(8000, 1500 + 600 * fiches.length));
  if (!r || !Array.isArray(r.tableau) || !r.tableau.length) return null;
  const retenus = [...new Set((Array.isArray(r.retenus) ? r.retenus : fiches.map((_, i) => i)).map(Number).filter(i => Number.isInteger(i) && fiches[i]))];
  if (retenus.length < 2) return null;
  const choisis = retenus.map(i => fiches[i]), n = choisis.length, idx = v => Number.isInteger(v) && v >= 0 && v < n ? v : -1;
  return {
    id: identifiant(`groupe:${cleFamille || choisis.map(f => f.id).sort().join('|')}`), type: 'comparatif', groupe: true,
    membres: fiches.map(f => f.id).sort(),
    produits: choisis.map(f => ({ id: f.id, nom: f.produit, note: f.noteGlobale, image: f.image || null })),
    categorie: fiches[0].categorie, gamme: fiches[0].gamme || '',
    titre: String(r.titre || `Quel ${fiches[0].categorie} choisir ?`).slice(0, 120), intro: r.intro || '',
    tableau: r.tableau.filter(l => l && l.critere).slice(0, 18).map(l => ({ critere: l.critere, valeurs: Array.from({ length: n }, (_, i) => String((l.valeurs || [])[i] ?? 'non précisé')), meilleur: idx(l.meilleur) })),
    pourQui: Array.from({ length: n }, (_, i) => String((r.pourQui || [])[i] || '')), gagnant: idx(r.gagnant), verdict: r.verdict || '',
    origine: 'ia', sources: [], date: new Date().toISOString()
  };
}
