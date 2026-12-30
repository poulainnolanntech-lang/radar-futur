// Comparateur de prix : les prix réellement vus dans les bons plans des sites français (flux RSS publics),
// rattachés aux produits du comparateur. Pas d'IA : on lit le prix dans le titre du bon plan et on vérifie
// que le titre désigne exactement le produit (même modèle, pas une variante « Pro »/« Ultra », pas un accessoire).
//  -> data/prix.json : { [idProduit]: { nom, cat, lancement, obs: [{ prix, marchand, source, lien, titre, date }] } }
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { lireFlux } from './rss.mjs';
import { identifiantProduit, sansAccents } from '../../assistant/enquete.mjs';

const FLUX = [
  { nom: 'Dealabs', url: 'https://www.dealabs.com/rss/hot.xml' },
  { nom: 'Les Numériques', url: 'https://www.lesnumeriques.com/rss-gooddeals.xml' },
  { nom: 'Frandroid', url: 'https://www.frandroid.com/bons-plans/feed' },
  { nom: 'Numerama', url: 'https://www.numerama.com/bons-plans/feed/' },
  { nom: 'Clubic', url: 'https://www.clubic.com/feed/bons-plans/rss' }
];
const VARIANTES = ['ultra', 'pro', 'plus', 'max', 'mini', 'lite', 'fe', 'edge', 'neo', 'air', 'fold', 'flip', 'se', 'xl', 'slim', 'oled', 'qled'];
const ACCESSOIRES = /\b(coque|etui|housse|protection|protege|verre trempe|film|chargeur|cable|adaptateur|support|bracelet|station|dock|stylet|clavier pour|sacoche|batterie externe|reconditionne|occasion|location)\b/;
const lire = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };

// prix en euros dans un texte : « 899 € », « 1 099,99€ », « 899€ au lieu de 1 199 € » (on garde le premier vrai prix).
// Un montant remboursé, une remise, un bon d'achat ou un prix par mois n'est pas un prix.
export function extrairePrix(t) {
  const s = String(t).replace(/[\u00a0\u202f]/g, ' '), re = /(\d{1,3}(?:[ .]\d{3})+|\d+)(?:[,.](\d{1,2}))?\s?(?:€|euros?\b)/gi;
  for (let m; (m = re.exec(s));) {
    const avant = s.slice(Math.max(0, m.index - 34), m.index).toLowerCase(), apres = s.slice(re.lastIndex, re.lastIndex + 26).toLowerCase();
    if (/(-|−|–|odr|odr de|via|et|perd pr[èe]s de|pr[èe]s de|remises? de|r[ée]ductions? de|rabais de|baisse de|baisse son prix de|[ée]conomis\w*|jusqu['’][àa]|au lieu de|rembours\w*|cagnott\w*|bons? d['’]achat de|bonus de|offerts?|d[èe]s|plus de|moins de|sous les|sous la barre des|gagne\w*|perd|retire|enl[èe]ve|baisse)\s*(les |de |ses )?$/.test(avant)) continue;
    if (/^\s*(\/|par )\s*mois|^\s*(moins ch[eè]r|en moins|d['’]odr|paiement|via|de (r[ée]duction|remise|rabais|moins|bon|cash)|offerts?|rembours|en bon|d['’][ée]conomie|sur la|cagnott)/.test(apres)) continue;
    const v = Number(m[1].replace(/[ .]/g, '')) + (m[2] ? Number(m[2].padEnd(2, '0')) / 100 : 0);
    if (v >= 5 && v < 20000) return Math.round(v * 100) / 100;
  }
  return null;
}
function marchand(t) {
  const m = String(t).match(/\b(?:chez|sur|via)\s+(Amazon|Cdiscount|Fnac|Darty|Boulanger|Rakuten|Carrefour|Leclerc|Auchan|Ldlc|LDLC|Rue du Commerce|Materiel\.net|Back Market|AliExpress|Free|Bouygues|Orange|SFR|Samsung|Apple|Xiaomi|Google Store|Electro Dépôt|Electro Depot|Darty|Bol|Ubaldi|Grosbill|Topachat|Top Achat|E\.Leclerc|Lidl|Ikea|Decathlon|Son-Vidéo|Cobra)\b/i);
  return m ? m[1] : '';
}
// le bon plan parle-t-il exactement de ce produit ? Le nom du modèle doit être écrit tel quel, mots à la suite, avec la marque
// (ou une gamme connue de tous : Galaxy, iPhone…), et rien qui en fasse un autre produit juste après.
const GAMMES = ['galaxy', 'iphone', 'ipad', 'macbook', 'airpods', 'pixel', 'playstation', 'xbox', 'switch', 'thinkpad', 'zenbook', 'surface', 'redmi', 'poco', 'roomba', 'kindle', 'bravia', 'geforce', 'radeon', 'ryzen', 'soundcore', 'dyson'];
export function memeProduit(nom, titre) {
  const propre = x => sansAccents(x).replace(/\+/g, ' plus ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const t = ` ${propre(titre)} `;
  if (ACCESSOIRES.test(t) || /\b(lot de|pack de|compatible|pour (iphone|galaxy|samsung|apple|pixel))\b/.test(t)) return false;
  const l = propre(nom).split(' '), marque = l[0], modele = (GAMMES.includes(l[0]) ? l : l.slice(1)).filter(m => !['5g', '4g', 'edition'].includes(m));
  if (!modele.length || !(t.includes(` ${marque} `) || GAMMES.includes(marque) || modele.some(m => GAMMES.includes(m)))) return false;
  const suite = t.match(new RegExp(` ${modele.join('(?: (?:5g|4g|ultrabook|smartphone|[0-9]{4}))? ')}( .*)$`)); if (!suite) return false;
  const apres = suite[1].trim().split(' ').slice(0, 3);
  // une variante écrite juste après (« S26 Ultra » pour « S26 ») : autre produit
  return !apres.some((m, i) => VARIANTES.includes(m) && !modele.includes(m) && (i === 0 || VARIANTES.includes(apres[0]) || /^(5g|4g)$/.test(apres[0]))) && !/^[0-9]{1,2}$/.test(apres[0] || '');
}
// sous ce prix, ce n'est pas le produit (accessoire, acompte, erreur de lecture)
const MINIMUM = { smartphone: 70, tablette: 70, 'pc-portable': 180, 'mini-pc': 90, montre: 25, tv: 110, console: 90, drone: 40, 'carte-graphique': 90, processeur: 45, 'appareil-photo': 90, videoprojecteur: 50, 'aspirateur-robot': 70, 'aspirateur-balai': 40, trottinette: 130, 'velo-electrique': 350, 'voiture-electrique': 6000, 'robot-tondeuse': 200, liseuse: 50, 'ecran-pc': 60 };
// une puce citée dans la fiche d'un PC n'est pas vendue seule ; un jeu « sur Switch 2 » n'est pas la console
const autreObjet = (p, titre) => { const t = sansAccents(titre); return ['carte-graphique', 'processeur', 'ssd'].includes(p.cat) && /\b(pc|portable|ordinateur|laptop|tour|gamer)\b/.test(t) || p.cat === 'console' && /\b(sur|jeux?|manette|precommande|edition (day|collector|integrale)|dematerialise)\b/.test(t) && !/\b(console|pack|bundle)\b/.test(t); };
// un modèle haut de gamme récent n'est jamais bradé à ces prix-là : c'est une remise mal lue
const MINIMUM_HAUT = { smartphone: 330, tablette: 230, 'pc-portable': 600, montre: 110, tv: 500, console: 250, casque: 90, 'appareil-photo': 400, videoprojecteur: 350, 'aspirateur-robot': 230, 'aspirateur-balai': 180, drone: 250 };
// « la tablette X en pack avec l'enceinte Y à 279 € » : ce n'est pas le prix de Y
const secondaire = (p, titre) => { const t = ` ${sansAccents(titre).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ')} `, fin = sansAccents(p.nom).replace(/[^a-z0-9 ]+/g, ' ').trim().split(' ').slice(-2).join(' '), i = t.indexOf(` ${fin} `), k = t.search(/ (pack|avec|offerte?s?|inclus|bundle) /); return k >= 0 && (/ pack /.test(t) ? i > k : i > k && !/^ avec /.test(t.slice(k)) ); };
const credible = (p, prix) => prix >= Math.max(MINIMUM[p.cat] || 8, p.gamme === 'haut de gamme' ? MINIMUM_HAUT[p.cat] || 0 : 0) && !(p.lancement && (prix < p.lancement * 0.35 || prix > p.lancement * 1.35));

// un montant du titre qui n'est pas un prix (remise, cagnotte), ou un prix sans rapport avec les autres relevés du même produit : on jette
function verifier(e) {
  const l = e.obs.filter(x => memeProduit(e.nom, x.titre) && !autreObjet(e, x.titre) && !secondaire(e, x.titre) && credible(e, x.prix) && (/€/.test(x.titre) ? extrairePrix(x.titre) === x.prix : true)), haut = Math.max(0, ...l.map(x => x.prix));
  return l.filter(x => x.prix >= haut * 0.45);
}
export const nettoyer = base => { for (const [id, e] of Object.entries(base)) { e.obs = verifier(e); if (!e.obs.length) delete base[id]; } return base; };
export async function majPrix({ racine, dossierDonnees, journal, maintenant = Date.now() }) {
  // produits suivis : ceux du catalogue (avec prix de lancement) + la liste de départ
  const index = await lire(join(dossierDonnees, 'catalogue', 'index.json'), []);
  const depart = await lire(join(racine, 'config', 'produits-depart.json'), []);
  const produits = new Map();
  for (const p of index) produits.set(p.id, { id: p.id, nom: p.nom, cat: p.categorie, gamme: p.gamme || '', lancement: typeof p.prix === 'number' ? p.prix : null });
  // config/produits-depart.json : { categorie: ["nom", ...] }
  for (const [cat, noms] of Object.entries(depart || {})) {
    if (!Array.isArray(noms)) continue;
    for (const nom of noms) { const id = identifiantProduit(nom); if (nom && !produits.has(id)) produits.set(id, { id, nom, cat, lancement: null }); }
  }
  const fichier = join(dossierDonnees, 'prix.json');
  const base = await lire(fichier, {});
  let lus = 0, nouveaux = 0;
  const offres = [];
  await Promise.all(FLUX.map(async f => {
    try {
      const r = await fetch(f.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarFuturBot/2.0)' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return;
      const items = lireFlux(await r.text()); lus++;
      for (const it of items) {
        if (!it.date || maintenant - it.date.getTime() > 10 * 864e5) continue;
        const prix = extrairePrix(it.titre) ?? extrairePrix(it.extrait.slice(0, 300));
        if (prix) offres.push({ ...it, prix, source: f.nom });
      }
    } catch { /* flux suivant */ }
  }));
  for (const o of offres) {
    for (const p of produits.values()) {
      if (!memeProduit(p.nom, o.titre) || autreObjet(p, o.titre) || secondaire(p, o.titre)) continue;
      if (!credible(p, o.prix)) continue;
      const e = base[p.id] ||= { nom: p.nom, cat: p.cat, gamme: p.gamme, lancement: p.lancement, obs: [] };
      e.gamme = p.gamme || e.gamme;
      e.nom = p.nom; e.cat = p.cat || e.cat; if (p.lancement) e.lancement = p.lancement;
      if (e.obs.some(x => x.lien === o.lien)) continue;
      e.obs.push({ prix: o.prix, marchand: marchand(`${o.titre} ${o.extrait}`), source: o.source, lien: o.lien, titre: o.titre.slice(0, 140), date: o.date.toISOString() });
      nouveaux++;
    }
  }
  // on garde 90 jours d'historique par produit
  for (const [id, e] of Object.entries(base)) {
    // tout ce qui est déjà noté repasse les mêmes contrôles : les anciennes erreurs disparaissent
    e.obs = verifier(e).filter(x => maintenant - Date.parse(x.date) < 90 * 864e5).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(-80);
    if (!e.obs.length) delete base[id];
  }
  await writeFile(fichier, JSON.stringify(base));
  journal.push(`Prix : ${lus}/${FLUX.length} flux de bons plans lus, ${nouveaux} nouveau(x) prix, ${Object.keys(base).length} produit(s) avec un prix`);
  return nouveaux;
}
