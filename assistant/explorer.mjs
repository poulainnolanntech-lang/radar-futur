/* Explorations immersives : une entreprise, un produit ou une technologie racontés comme un magazine interactif
   (frise chronologique, chiffres clés, chapitres, produits phares, anatomie d'un appareil, voyage dans le temps).
   Partagé par l'assistant (à la demande) et par le robot (explorations préparées à l'avance). */
import { wikipedia, rechercheWeb, sansAccents } from './enquete.mjs';

export const slugExploration = s => sansAccents(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'sujet';

const ZONES = ['ecran', 'puce', 'camera', 'batterie', 'memoire', 'chassis', 'connectique', 'audio', 'capteurs', 'refroidissement', 'moteur', 'roues', 'habitacle', 'logiciel'];

const BASE_EXPLORATION = `Tu es le rédacteur en chef d'un magazine tech haut de gamme, en français. À partir des sources fournies (et de tes connaissances sûres),
tu écris une EXPLORATION IMMERSIVE du sujet demandé : un récit visuel, concret et précis, pas une fiche Wikipédia.
Détermine son type : "entreprise", "produit" (un appareil, un modèle, une gamme, une console, une voiture…) ou "technologie".
Les champs "image" sont des titres d'articles Wikipédia qui existent vraiment (en français si possible) et précis (ex. « iPhone 3G », « Steve Jobs », « Apple Park »).
Années au format "1976". Valeurs numériques en nombres (point décimal). Ton vivant, sans superlatifs creux. Jamais de chiffre inventé : en cas de doute, omets-le.
Réponds UNIQUEMENT en JSON strict, dans l'ordre des champs indiqué (le site affiche chaque partie dès qu'elle est écrite).`;

// L'exploration est écrite en deux moitiés, en même temps, par deux IA : le récit (a) et le dossier (b)
export function consigneExploration(partie = 'a') {
  if (partie === 'a') return `${BASE_EXPLORATION}
Ta partie : l'OUVERTURE (d'autres rédacteurs écrivent en parallèle la frise chronologique et le dossier : ne les écris pas).
{
 "type": "entreprise" | "produit" | "technologie",
 "titre": "nom officiel",
 "accroche": "phrase forte, 14 mots maximum",
 "resume": "3 phrases vivantes",
 "couleur": "couleur emblématique du sujet en hexadécimal (#RRGGBB), assez soutenue pour un texte blanc posé dessus",
 "chiffres": [ 4 à 6 { "label": "Chiffre d'affaires", "valeur": "391", "unite": "Md$", "precision": "2024" } ],
 "anecdote": "un fait étonnant et vrai",
 "pistes": ["4 à 6 sujets à explorer ensuite : produits, technologies, filiales, rivaux"]
}`;
  if (partie === 'f') return `${BASE_EXPLORATION}
Ta partie : la FRISE CHRONOLOGIQUE (d'autres rédacteurs écrivent le reste en parallèle).
{
 "frise": [ 8 à 12 moments clés, du plus ancien au plus récent : { "annee": "1976", "titre": "titre court", "texte": "2 à 3 phrases", "image": "titre d'article Wikipédia illustrant ce moment (produit, personne, lieu)" } ]
}
Pour une technologie, la frise raconte son invention et ses grandes étapes. Pour un produit, sa lignée (générations successives). Va droit au but : commence la frise tout de suite.`;
  return `${BASE_EXPLORATION}
Ta partie : le DOSSIER (d'autres rédacteurs écrivent en parallèle la frise et les chiffres clés : ne les répète pas).
{
 "type": "entreprise" | "produit" | "technologie",
 "chapitres": [ 4 à 5 { "titre": "Comment elle gagne de l'argent", "texte": "4 à 6 phrases", "points": ["3 à 4 faits courts"], "image": "titre d'article Wikipédia" } ],
 "evolution": { "titre": "Chiffre d'affaires annuel", "unite": "Md$", "points": [ 6 à 10 { "annee": "2016", "valeur": 215.6 } ] } ou null,
 "repartition": { "titre": "D'où vient l'argent", "parts": [ 3 à 6 { "label": "iPhone", "valeur": 51 } ] } ou null,
 "produits": [ 4 à 8 { "nom": "", "annee": "", "description": "1 phrase", "image": "titre d'article Wikipédia" } ],
 "personnes": [ 2 à 4 { "nom": "", "role": "", "image": "titre d'article Wikipédia de la personne" } ],
 "anatomie": { "categorie": "smartphone|ordinateur|tablette|montre|console|voiture|casque|tv|autre", "composants": [ 5 à 8 { "zone": "${ZONES.join('|')}", "nom": "Écran", "valeur": "6,3 pouces OLED 120 Hz", "explication": "2 phrases claires sur son rôle" } ] } ou null,
 "comparaison": { "ancien": "nom d'un modèle de la même lignée 10 à 15 ans plus tôt", "anneeAncien": "2012", "lignes": [ 5 à 7 { "critere": "Puce", "ancien": "", "actuel": "", "facteur": "×30 (ou vide)" } ] } ou null,
 "concurrents": ["3 à 6 noms"]
}
Règles : "evolution" (une grandeur suivie dans le temps : chiffre d'affaires, ventes, utilisateurs, performances…) et "repartition" (seulement pour une entreprise) n'utilisent que des chiffres présents dans les sources ou connus avec certitude, sinon null.
"anatomie" et "comparaison" : seulement pour un produit physique, sinon null. Pour une technologie, les chapitres expliquent comment elle fonctionne, à quoi elle sert et ses limites ; "produits" = les produits qui l'utilisent.`;
}

export function consigneDuel() {
  return `Tu es le rédacteur en chef d'un magazine tech, en français. On te donne deux produits, souvent de deux époques différentes (ex. un téléphone de 2010 et un d'aujourd'hui).
Écris un VOYAGE DANS LE TEMPS qui les compare de façon vivante et précise, avec des chiffres exacts (fiches techniques réelles ; si tu ne sais pas, laisse vide).
Réponds UNIQUEMENT en JSON strict, dans cet ordre :
{
 "titre": "iPhone 4 contre iPhone 17 Pro",
 "accroche": "phrase forte, 14 mots maximum",
 "a": { "nom": "nom exact", "annee": "2010", "prix": "prix de lancement (ex. 629 €)", "resume": "2 phrases", "image": "titre d'article Wikipédia du produit" },
 "b": { même structure },
 "lignes": [ 7 à 10 { "critere": "Puce", "a": "valeur courte", "b": "valeur courte", "gagnant": "a" | "b" | "egal", "facteur": "×30 (ou vide si non chiffrable)" } ],
 "faits": [ 3 à 4 faits marquants sur ce qui a changé entre les deux (1 phrase chacun) ],
 "entre": [ 3 à 6 { "annee": "2014", "evenement": "ce qui s'est passé entre les deux (innovation, rupture)" } ],
 "verdict": "3 phrases : ce que l'écart raconte de l'évolution de la technologie"
}`;
}

export async function dossierExploration(sujet, { tavilyCle = '', etape = () => {} } = {}) {
  etape(`Lecture de Wikipédia et des sources sur « ${sujet} »…`);
  const [wiki, web] = await Promise.all([
    wikipedia(sujet).catch(() => null),
    rechercheWeb([`${sujet} histoire chiffres clés`, `${sujet} actualité ${new Date().getFullYear()}`], { tavilyCle, n: 8 }).catch(() => [])
  ]);
  etape(`${[wiki && 'Wikipédia', web.length && `${web.length} page${web.length > 1 ? 's' : ''} web`].filter(Boolean).join(' et ') || 'Peu de sources'} : l’IA écrit la frise, les chapitres et les chiffres…`);
  return { wiki, web };
}

export function texteExploration(sujet, d, extra = '') {
  const morceaux = [`SUJET DEMANDÉ : ${sujet}`];
  if (d.wiki) {
    morceaux.push(`WIKIPÉDIA (${d.wiki.titre}) :\n${String(d.wiki.texte || '').slice(0, 5000)}`);
    if (d.wiki.infobox && Object.keys(d.wiki.infobox).length) morceaux.push(`INFOBOX : ${JSON.stringify(d.wiki.infobox).slice(0, 1500)}`);
  }
  for (const w of (d.web || []).slice(0, 8)) morceaux.push(`WEB — ${w.titre || ''} (${w.url || ''}) : ${String(w.texte || w.contenu || w.extrait || '').slice(0, 700)}`);
  if (extra) morceaux.push(extra);
  return morceaux.join('\n\n').slice(0, 14000);
}

// Lit un JSON même incomplet (réponse en cours d'écriture ou coupée) : garde tous les éléments déjà terminés
export function jsonPartiel(texte) {
  const s0 = String(texte || ''), i0 = s0.indexOf('{'); if (i0 < 0) return null;
  const s = s0.slice(i0);
  try { return JSON.parse(s.slice(0, s.lastIndexOf('}') + 1)); } catch { /* incomplet : on répare */ }
  const pile = []; let chaine = false, echap = false, sur = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (chaine) { if (echap) echap = false; else if (c === '\\') echap = true; else if (c === '"') chaine = false; continue; }
    if (c === '"') chaine = true;
    else if (c === '{' || c === '[') pile.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') { pile.pop(); sur = { fin: i + 1, pile: pile.slice() }; if (!pile.length) break; }
    else if (c === ',') sur = { fin: i, pile: pile.slice() };
  }
  if (!sur) return null;
  try { return JSON.parse(s.slice(0, sur.fin) + sur.pile.reverse().join('')); } catch { return null; }
}

const txt = (v, n = 400) => (typeof v === 'string' || typeof v === 'number') ? String(v).replace(/\s+/g, ' ').trim().slice(0, n) : '';
const nombre = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const liste = (v, n) => (Array.isArray(v) ? v : []).filter(Boolean).slice(0, n);

export function nettoyerExploration(r, sujet, d = {}) {
  if (!r || typeof r !== 'object') throw new Error('Exploration vide');
  const type = ['entreprise', 'produit', 'technologie'].includes(r.type) ? r.type : 'entreprise';
  const x = {
    sujet, slug: slugExploration(sujet), type,
    titre: txt(r.titre, 80) || sujet, accroche: txt(r.accroche, 140), resume: txt(r.resume, 700),
    couleur: /^#[0-9a-f]{6}$/i.test(r.couleur || '') ? r.couleur : '#7b52ff',
    chiffres: liste(r.chiffres, 6).map(c => ({ label: txt(c.label, 40), valeur: txt(c.valeur, 24), unite: txt(c.unite, 16), precision: txt(c.precision, 30) })).filter(c => c.label && c.valeur),
    frise: liste(r.frise, 14).map(f => ({ annee: txt(f.annee, 12), titre: txt(f.titre, 90), texte: txt(f.texte, 600), image: txt(f.image, 90) })).filter(f => f.annee && f.titre),
    chapitres: liste(r.chapitres, 6).map(c => ({ titre: txt(c.titre, 80), texte: txt(c.texte, 1200), points: liste(c.points, 5).map(p => txt(p, 200)).filter(Boolean), image: txt(c.image, 90) })).filter(c => c.titre && c.texte),
    produits: liste(r.produits, 8).map(p => ({ nom: txt(p.nom, 70), annee: txt(p.annee, 12), description: txt(p.description, 220), image: txt(p.image, 90) })).filter(p => p.nom),
    personnes: liste(r.personnes, 4).map(p => ({ nom: txt(p.nom, 60), role: txt(p.role, 90), image: txt(p.image, 90) })).filter(p => p.nom),
    concurrents: liste(r.concurrents, 6).map(c => txt(c, 50)).filter(Boolean),
    pistes: liste(r.pistes, 6).map(c => txt(c, 70)).filter(Boolean),
    anecdote: txt(r.anecdote, 400),
    le: new Date().toISOString()
  };
  x.frise.sort((a, b) => (parseInt(a.annee) || 0) - (parseInt(b.annee) || 0));
  const ev = r.evolution && Array.isArray(r.evolution.points) ? r.evolution : null;
  if (ev) {
    const pts = ev.points.map(p => ({ annee: txt(p.annee, 10), valeur: nombre(p.valeur) })).filter(p => p.annee && p.valeur !== null).slice(0, 12);
    if (pts.length >= 3) x.evolution = { titre: txt(ev.titre, 60) || 'Évolution', unite: txt(ev.unite, 12), points: pts };
  }
  const rep = r.repartition && Array.isArray(r.repartition.parts) ? r.repartition : null;
  if (rep) {
    const parts = rep.parts.map(p => ({ label: txt(p.label, 40), valeur: nombre(p.valeur) })).filter(p => p.label && p.valeur > 0).slice(0, 7);
    if (parts.length >= 2) x.repartition = { titre: txt(rep.titre, 60) || 'Répartition', parts };
  }
  const an = r.anatomie && Array.isArray(r.anatomie.composants) ? r.anatomie : null;
  if (an && type === 'produit') {
    const comps = an.composants.map(c => ({ zone: ZONES.includes(c.zone) ? c.zone : 'logiciel', nom: txt(c.nom, 40), valeur: txt(c.valeur, 90), explication: txt(c.explication, 320) })).filter(c => c.nom).slice(0, 9);
    if (comps.length >= 3) x.anatomie = { categorie: txt(an.categorie, 20) || 'autre', composants: comps };
  }
  const cp = r.comparaison && Array.isArray(r.comparaison.lignes) ? r.comparaison : null;
  if (cp && type === 'produit' && cp.ancien) {
    const lignes = cp.lignes.map(l => ({ critere: txt(l.critere, 40), ancien: txt(l.ancien, 70), actuel: txt(l.actuel, 70), facteur: txt(l.facteur, 16) })).filter(l => l.critere && (l.ancien || l.actuel)).slice(0, 8);
    if (lignes.length >= 3) x.comparaison = { ancien: txt(cp.ancien, 60), anneeAncien: txt(cp.anneeAncien, 10), lignes };
  }
  if (d.wiki?.image?.url) x.image = { url: d.wiki.image.url, fichier: d.wiki.image.fichier || '', source: d.wiki.lien || '' };
  x.sources = [d.wiki && { titre: `Wikipédia — ${d.wiki.titre}`, url: d.wiki.lien }, ...(d.web || []).slice(0, 8).map(w => ({ titre: txt(w.titre, 100) || w.url, url: w.url }))]
    .filter((s, i, t) => s && s.url && t.findIndex(y => y && decodeURIComponent(y.url) === decodeURIComponent(s.url)) === i).slice(0, 7);
  if (x.frise.length < 3 && x.chapitres.length < 2) throw new Error('Exploration trop pauvre');
  return x;
}

// Version sans diffusion (robot) : les deux moitiés sont demandées en parallèle puis réunies
export async function exploration(sujet, demander, { tavilyCle = '', etape = () => {} } = {}) {
  const d = await dossierExploration(sujet, { tavilyCle, etape });
  const source = texteExploration(sujet, d);
  const [a, f, b] = await Promise.all([demander(consigneExploration('a'), source, 2000), demander(consigneExploration('f'), source, 3500).catch(() => ({})), demander(consigneExploration('b'), source, 4500).catch(() => ({}))]);
  return nettoyerExploration({ ...(b || {}), ...(f || {}), ...(a || {}) }, sujet, d);
}

export function nettoyerDuel(r, nomA, nomB) {
  if (!r || typeof r !== 'object') throw new Error('Comparaison vide');
  const cote = (o, nom) => ({ nom: txt(o?.nom, 70) || nom, annee: txt(o?.annee, 10), prix: txt(o?.prix, 50), resume: txt(o?.resume, 400), image: txt(o?.image, 90) });
  const x = {
    titre: txt(r.titre, 100) || `${nomA} contre ${nomB}`, accroche: txt(r.accroche, 140),
    a: cote(r.a, nomA), b: cote(r.b, nomB),
    lignes: liste(r.lignes, 12).map(l => ({ critere: txt(l.critere, 40), a: txt(l.a, 80), b: txt(l.b, 80), gagnant: ['a', 'b', 'egal'].includes(l.gagnant) ? l.gagnant : 'egal', facteur: txt(l.facteur, 16) })).filter(l => l.critere && (l.a || l.b)),
    faits: liste(r.faits, 5).map(f => txt(f, 240)).filter(Boolean),
    entre: liste(r.entre, 8).map(e => ({ annee: txt(e.annee, 10), evenement: txt(e.evenement, 240) })).filter(e => e.annee && e.evenement),
    verdict: txt(r.verdict, 700), le: new Date().toISOString()
  };
  if (x.lignes.length < 3) throw new Error('Comparaison trop pauvre');
  return x;
}

/* ---------- Conseiller d'achat : questionnaire sur mesure puis recommandations ---------- */
export function consigneQuestions(phase) {
  return `Tu es un conseiller d'achat expert, chaleureux et précis, en français. Le lecteur cherche un produit (n'importe lequel : téléphone, voiture, aspirateur, vélo, TV…).
${phase === 1
    ? `PHASE 1 : crée 7 à 8 questions générales mais adaptées à CE produit : usage principal, qui l'utilisera, budget (question "curseur" en euros avec des bornes réalistes pour ce produit), critères qui comptent (question "importance" avec 5 à 7 critères propres à ce produit), contraintes, préférences de marque ou de style.`
    : `PHASE 2 : à partir des réponses déjà données, crée 5 à 7 questions d'approfondissement très ciblées qui départagent vraiment les modèles (ex. pour une voiture : kilomètres par an, recharge possible à domicile, nombre de places ; pour un téléphone : photo de nuit, jeux, taille d'écran, écosystème). Ne repose aucune question déjà posée.`}
Varie les formats pour que ce soit agréable et interactif. Types possibles :
- "choix" : une seule réponse parmi 3 à 6 options ; chaque option a un "label" court, un "emoji" et une "description" de quelques mots
- "multi" : plusieurs réponses possibles parmi 3 à 8 options (mêmes champs)
- "curseur" : nombre avec "min", "max", "pas", "unite" et "defaut"
- "importance" : liste de "criteres" (3 à 7 libellés courts) que le lecteur note de 0 à 4
- "ouinon" : question fermée
Réponds en JSON strict : {"titre":"titre engageant du questionnaire","intro":"une phrase","questions":[{"id":"court-sans-espace","type":"choix","question":"","aide":"précision optionnelle","options":[{"label":"","emoji":"","description":""}],"min":0,"max":0,"pas":0,"unite":"","defaut":0,"criteres":[]}]}`;
}

export function nettoyerQuestions(r, prefixe = 'q') {
  const types = ['choix', 'multi', 'curseur', 'importance', 'ouinon'];
  const qs = liste(r?.questions, 10).map((q, i) => {
    const type = types.includes(q.type) ? q.type : 'choix';
    const o = { id: `${prefixe}${i + 1}`, type, question: txt(q.question, 160), aide: txt(q.aide, 160) };
    if (type === 'choix' || type === 'multi') o.options = liste(q.options, 8).map(op => typeof op === 'string' ? { label: txt(op, 50) } : { label: txt(op.label, 50), emoji: txt(op.emoji, 4), description: txt(op.description, 70) }).filter(op => op.label);
    if (type === 'curseur') { o.min = nombre(q.min) ?? 0; o.max = nombre(q.max) ?? 1000; if (o.max <= o.min) o.max = o.min + 100; o.pas = nombre(q.pas) || Math.max(1, Math.round((o.max - o.min) / 50)); o.unite = txt(q.unite, 10); o.defaut = Math.min(o.max, Math.max(o.min, nombre(q.defaut) ?? Math.round((o.min + o.max) / 2))); }
    if (type === 'importance') o.criteres = liste(q.criteres, 7).map(c => txt(c, 40)).filter(Boolean);
    return o;
  }).filter(q => q.question && (!['choix', 'multi'].includes(q.type) || q.options.length >= 2) && (q.type !== 'importance' || q.criteres.length >= 2));
  return { titre: txt(r?.titre, 90), intro: txt(r?.intro, 220), questions: qs };
}

export function consigneResultat() {
  return `Tu es un conseiller d'achat expert et honnête, en français. À partir des réponses du lecteur et des sources (prix et modèles actuels), recommande les produits qui lui conviennent VRAIMENT.
Uniquement des modèles qui existent et sont achetables aujourd'hui (${new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}) ; prix réalistes en euros ; si les sources ne donnent pas de prix, indique une fourchette prudente.
Réponds en JSON strict :
{"profil":"son profil en une phrase, en le tutoyant pas : vouvoiement","criteres":[{"nom":"","poids":0à100}],
 "recommandations":[ 3 { "nom":"modèle précis","prix":"≈ 899 €","score":0à100,"titre":"Le meilleur choix pour vous / Le plus économique / L'option premium","pourquoi":["3 raisons liées à SES réponses"],"compromis":"ce qu'il faut accepter","idealSi":"une phrase","notes":{"critère":0à10} } ],
 "alternatives":["2 à 3 autres modèles à regarder"],
 "conseils":["3 conseils d'achat concrets (moment d'acheter, pièges, accessoires…)"]}`;
}

export function nettoyerResultat(r) {
  const recs = liste(r?.recommandations, 4).map(x => ({
    nom: txt(x.nom, 80), prix: txt(x.prix, 40), score: Math.max(0, Math.min(100, Math.round(nombre(x.score) ?? 70))), titre: txt(x.titre, 60),
    pourquoi: liste(x.pourquoi, 4).map(p => txt(p, 200)).filter(Boolean), compromis: txt(x.compromis, 220), idealSi: txt(x.idealSi, 200),
    notes: Object.fromEntries(Object.entries(x.notes && typeof x.notes === 'object' ? x.notes : {}).slice(0, 8).map(([k, v]) => [txt(k, 40), Math.max(0, Math.min(10, nombre(v) ?? 0))]))
  })).filter(x => x.nom);
  if (!recs.length) throw new Error('Aucune recommandation');
  return {
    profil: txt(r.profil, 300), recommandations: recs,
    criteres: liste(r.criteres, 8).map(c => ({ nom: txt(c.nom, 40), poids: Math.max(0, Math.min(100, nombre(c.poids) ?? 50)) })).filter(c => c.nom),
    alternatives: liste(r.alternatives, 4).map(a => txt(a, 70)).filter(Boolean),
    conseils: liste(r.conseils, 4).map(a => txt(a, 240)).filter(Boolean)
  };
}
