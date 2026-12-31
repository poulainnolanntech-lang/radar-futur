// Quelle version acheter, à quel prix aujourd'hui, et est-ce le bon moment ?
// Règle : un prix n'est montré que s'il est écrit, tel quel, dans une page qu'on a lue. Sinon la version reste sans prix.
import { tavily, bingWeb, bingActualites, lirePageTexte, correspondance, autreVersion } from './enquete.mjs';

const coupe = (s, n) => String(s || '').slice(0, n);
const texte = (s, n) => typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : '';
const hote = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'Web'; } };
/** « 1 469,00 € » et « 1.469€ » deviennent « 1469,00 € » et « 1469€ ». */
export const chiffresColles = t => String(t || '').replace(/(\d)[\s\u00a0\u202f.](?=\d{3}(?!\d))/g, '$1');
/** Ce prix est-il vraiment écrit dans ce texte, avec un signe euro ? */
export function prixEcrit(prix, t) {
  if (!(prix > 0)) return false;
  const e = Math.floor(prix), c = Math.round((prix - e) * 100), dec = c ? `[.,]${String(c).padStart(2, '0')}` : '(?:[.,]\\d{2})?';
  return new RegExp(`(?:^|[^\\d.,])${e}${dec}\\s*(?:€|euros?|eur\\b)|€\\s*${e}${dec}(?!\\d)`, 'i').test(chiffresColles(t));
}
// Autour de chaque prix d'une page : ce qui est écrit juste avant (le nom de la version y est souvent) et juste après.
export function passagesPrix(page, max = 1900) {
  const t = chiffresColles(String(page || '').replace(/\s+/g, ' ')), zones = [];
  for (const m of t.matchAll(/\d[\d.,]*\s*(?:€|euros?\b)|€\s*\d[\d.,]*/gi)) { const d = Math.max(0, m.index - 130), f = m.index + m[0].length + 45, z = zones.at(-1); if (z && d <= z[1]) z[1] = f; else zones.push([d, f]); }
  let r = ''; for (const [d, f] of zones) { const x = t.slice(d, f).trim(); if (r.length + x.length > max) { if (!r) r = x.slice(0, max); break; } if (!r.includes(x)) r += (r ? '\n' : '') + x; }
  return r;
}

// Un prix « du moment » vient d'une page récente, ou d'une page de marchand (toujours à jour). Un article de lancement d'il y a dix mois ne dit rien d'aujourd'hui.
const MARCHANDS = /(^|\.)(amazon|fnac|darty|boulanger|cdiscount|rueducommerce|ldlc|materiel|son-video|leclerc|carrefour|auchan|electrodepot|idealo|ledenicheur|dealabs|samsung|apple|google|mi|asus|garmin|bose|sony|dyson|backmarket)\.[a-z.]+$/;
const jourDe = d => { const t = Date.parse(d); return t ? new Date(t).toISOString().slice(0, 10) : null; };
const recente = s => s.date ? Date.now() - Date.parse(s.date) < 45 * 864e5 : MARCHANDS.test(hote(s.url));

/** Les pages où l'on peut lire un prix : recherche web, actualités (bons plans, tests), et les bons plans déjà relevés par le robot du site. */
export async function dossierAchat(nom, { tavilyCle = '', etape = () => {}, releves = [] } = {}) {
  etape(`Recherche des versions et des prix de « ${nom} »…`);
  const requetes = [`${nom} prix de toutes les versions en France`, `${nom} prix actuel promo meilleur prix`];
  const lots = await Promise.all([...requetes.map(q => tavily(tavilyCle, q, 6, { pages: true })), bingWeb(`${nom} prix`), bingActualites(`${nom} prix`, { n: 8 }), bingActualites(`${nom} promo`, { n: 6 })]);
  const l = lots.flat().filter((x, i, t) => x.url && t.findIndex(y => y.url === x.url) === i).filter(x => correspondance(nom, `${x.titre} ${x.url.replace(/[-_/]+/g, ' ')}`) >= 0.6 && !autreVersion(nom, x.titre)).slice(0, 9);
  if (l.length) etape(`Lecture de ${[...new Set(l.map(x => hote(x.url)))].slice(0, 3).join(', ')}…`);
  await Promise.all(l.filter(x => !x.page).slice(0, 5).map(async x => { x.page = await lirePageTexte(x.url, 40000).catch(() => '') || ''; }));
  return [...releves.map(o => ({ nom: o.source, titre: o.titre, url: o.lien, date: jourDe(o.date), texte: `${o.titre} : ${o.prix} €${o.marchand ? ` chez ${o.marchand}` : ''} (relevé le ${String(o.date).slice(0, 10)})`, tout: `${o.titre} ${String(o.prix).replace('.', ',')} €` })),
    ...l.map(x => ({ nom: hote(x.url), titre: texte(x.titre, 140), url: x.url, date: jourDe(x.date), texte: [/€|euro/i.test(x.contenu) ? x.contenu : '', passagesPrix(x.page)].filter(Boolean).join('\n'), tout: `${x.titre}\n${x.contenu}\n${coupe(x.page, 60000)}` }))].filter(x => /\d\s*(?:€|euros?\b)|€\s*\d/i.test(x.texte)).slice(0, 8);
}

export const consigneAchat = (cat, jour) => `Tu aides un lecteur français à acheter le bon ${cat.singulier}. Nous sommes le ${jour}.
Tu reçois un produit et des pages web numérotées. N'utilise QUE ces pages pour les prix : recopie-les tels quels, en euros, prix neuf en France. Un prix absent des pages vaut null. Ne confonds pas avec un autre modèle (Pro, Ultra, Plus, génération d'avant), un accessoire, une mensualité, une reprise ou un produit d'occasion.
"versions" : les variantes entre lesquelles on doit choisir en achetant CE produit (stockage, mémoire, taille, batterie, finition, pack…). Pas les couleurs. De la moins chère à la plus chère, 5 au plus. S'il n'y en a qu'une, une seule. "nom" : ce qui la distingue (« 256 Go », « 42 pouces »), jamais « Standard » ni le nom du produit seul.
"pour" : le besoin concret qui la justifie. "pasPour" : à qui elle ne sert à rien. Une phrase courte chacune, sans répéter le nom.
"choix" : une question simple qui départage les versions, avec 2 ou 3 réponses courtes, chacune menant au numéro d'une version. Vide s'il n'y a qu'une version.
"prise" : le numéro de la version que tu conseilles à la plupart des gens, et pourquoi en une phrase.
"maintenant" : le meilleur prix neuf du moment, lu dans une page récente (moins de six semaines), avec le marchand s'il est cité. Rien si toutes les pages sont anciennes.
"moment" : "acheter" ou "attendre", et pourquoi en une phrase (promotion, successeur annoncé dans les pages, prix au plus bas). Juge l'ancienneté du produit avec sa date de sortie, pas avec le ton des articles : un produit sorti il y a dix mois ne « vient » pas de sortir. Si rien ne permet de répondre, laisse "pourquoi" vide.
Vouvoie le lecteur. Aucun superlatif creux.
Réponds en JSON : {"versions":[{"nom":"256 Go","prix":0,"page":0,"pour":"","pasPour":""}],"choix":{"question":"","reponses":[{"texte":"","version":0}]},"prise":{"version":0,"pourquoi":""},"maintenant":{"prix":0,"marchand":"","page":0},"moment":{"avis":"acheter","pourquoi":""}}`;

const anciennete = s => { const m = String(s || '').match(/^(\d{4})-(\d\d)/); if (!m) return ''; const n = (new Date().getFullYear() - +m[1]) * 12 + new Date().getMonth() + 1 - +m[2]; return n < 0 ? '' : `Sorti en ${m[0]}, il y a ${n} mois.\n`; };
export const texteAchat = (nom, fiche, sources) => `PRODUIT : ${nom}\n${anciennete(fiche?.specs?.sortie)}${fiche?.specs ? `Fiche : ${coupe(JSON.stringify({ gamme: fiche.gamme, ...fiche.specs }), 900)}\n` : ''}\n${sources.map((s, i) => `[${i}] ${s.nom}${s.date ? ` (page du ${s.date})` : ''} : ${s.titre}\n${coupe(s.texte, 2300)}`).join('\n\n')}`;

/** Range et vérifie ce que l'IA a répondu. `lancement` : prix de sortie connu, pour écarter une mensualité ou un accessoire. */
export function nettoyerAchat(r, sources, lancement = null) {
  const plausible = p => typeof p === 'number' && p > 5 && (!lancement || (p > lancement * 0.3 && p < lancement * 4));
  const verifier = (prix, page, bonne = () => true) => {
    const p = typeof prix === 'string' ? parseFloat(chiffresColles(prix).replace(',', '.')) : prix; if (!plausible(p)) return null;
    const i = [Number(page), ...sources.keys()].find(k => sources[k] && bonne(sources[k]) && prixEcrit(p, sources[k].tout)); return i === undefined ? null : { prix: p, source: { nom: sources[i].nom, url: sources[i].url, ...(sources[i].date ? { date: sources[i].date } : {}) } };
  };
  const vues = new Set(), numeros = new Map();
  const versions = (Array.isArray(r?.versions) ? r.versions : []).map((v, i) => ({ i, nom: texte(v?.nom, 60), v })).filter(x => x.nom && !vues.has(x.nom.toLowerCase()) && vues.add(x.nom.toLowerCase())).slice(0, 5)
    .map(({ i, nom, v }) => ({ i, nom, ...(verifier(v.prix, v.page) || { prix: null, source: null }), pour: texte(v.pour, 170), pasPour: texte(v.pasPour, 170) }))
    .sort((a, b) => (a.prix ?? 1e9) - (b.prix ?? 1e9) || a.i - b.i);
  versions.forEach((v, k) => { numeros.set(v.i, k); delete v.i; });
  const num = n => numeros.has(Number(n)) ? numeros.get(Number(n)) : -1;
  const reponses = (Array.isArray(r?.choix?.reponses) ? r.choix.reponses : []).map(x => ({ texte: texte(x?.texte, 60), version: num(x?.version) })).filter(x => x.texte && x.version >= 0).slice(0, 4);
  const m = verifier(r?.maintenant?.prix, r?.maintenant?.page, recente);
  return {
    versions, sources: sources.map(({ nom, titre, url }) => ({ nom, titre, url })), quand: new Date().toISOString(),
    choix: versions.length > 1 && reponses.length > 1 && new Set(reponses.map(x => x.version)).size > 1 && texte(r.choix.question, 120) ? { question: texte(r.choix.question, 120), reponses } : null,
    prise: versions.length && num(r?.prise?.version) >= 0 ? { version: num(r.prise.version), pourquoi: texte(r.prise.pourquoi, 220) } : null,
    maintenant: m ? { ...m, marchand: texte(r.maintenant.marchand, 40) } : null,
    moment: ['acheter', 'attendre'].includes(r?.moment?.avis) && texte(r.moment.pourquoi, 220) ? { avis: r.moment.avis, pourquoi: texte(r.moment.pourquoi, 220) } : null
  };
}
