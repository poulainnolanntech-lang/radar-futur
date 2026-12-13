// Comparateur de prix : les prix réellement vus dans les bons plans des sites français (flux RSS publics),
// rattachés aux produits du comparateur. Pas d'IA : on lit le prix dans le titre du bon plan et on vérifie
// que le titre désigne exactement le produit (même modèle, pas une variante « Pro »/« Ultra », pas un accessoire).
//  -> data/prix.json : { [idProduit]: { nom, cat, lancement, obs: [{ prix, marchand, source, lien, titre, date }] } }
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { lireFlux } from './rss.mjs';
import { correspondance, identifiantProduit, sansAccents } from '../../assistant/enquete.mjs';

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

// prix en euros dans un texte : « 899 € », « 1 099,99€ », « 899€ au lieu de 1 199 € » (on garde le premier prix)
export function extrairePrix(t) {
  const m = String(t).replace(/ /g, ' ').match(/(\d{1,3}(?:[ .]\d{3})*|\d+)(?:[,.](\d{1,2}))?\s?(?:€|euros?\b)/i);
  if (!m) return null;
  const v = Number(m[1].replace(/[ .]/g, '')) + (m[2] ? Number(m[2].padEnd(2, '0')) / 100 : 0);
  return v >= 5 && v < 20000 ? Math.round(v * 100) / 100 : null;
}
function marchand(t) {
  const m = String(t).match(/\b(?:chez|sur|via)\s+(Amazon|Cdiscount|Fnac|Darty|Boulanger|Rakuten|Carrefour|Leclerc|Auchan|Ldlc|LDLC|Rue du Commerce|Materiel\.net|Back Market|AliExpress|Free|Bouygues|Orange|SFR|Samsung|Apple|Xiaomi|Google Store|Electro Dépôt|Electro Depot|Darty|Bol|Ubaldi|Grosbill|Topachat|Top Achat|E\.Leclerc|Lidl|Ikea|Decathlon|Son-Vidéo|Cobra)\b/i);
  return m ? m[1] : '';
}
// le bon plan parle-t-il exactement de ce produit ?
export function memeProduit(nom, titre) {
  const t = sansAccents(titre).replace(/[^a-z0-9+ ]+/g, ' ');
  if (ACCESSOIRES.test(t)) return false;
  if (correspondance(nom, titre) < 0.85) return false;
  const motsNom = new Set(sansAccents(nom).replace(/[^a-z0-9+ ]+/g, ' ').split(/\s+/));
  const motsTitre = t.split(/\s+/);
  // une variante présente dans le titre mais pas dans le nom (ex. « S26 Ultra » pour « S26 ») : autre produit
  return !VARIANTES.some(v => motsTitre.includes(v) && !motsNom.has(v));
}

export async function majPrix({ racine, dossierDonnees, journal, maintenant = Date.now() }) {
  // produits suivis : ceux du catalogue (avec prix de lancement) + la liste de départ
  const index = await lire(join(dossierDonnees, 'catalogue', 'index.json'), []);
  const depart = await lire(join(racine, 'config', 'produits-depart.json'), []);
  const produits = new Map();
  for (const p of index) produits.set(p.id, { id: p.id, nom: p.nom, cat: p.categorie, lancement: typeof p.prix === 'number' ? p.prix : null });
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
      if (!memeProduit(p.nom, o.titre)) continue;
      // garde-fou : un prix 4 fois plus bas que le prix de lancement est sûrement un accessoire ou une erreur
      if (p.lancement && (o.prix < p.lancement * 0.25 || o.prix > p.lancement * 1.6)) continue;
      const e = base[p.id] ||= { nom: p.nom, cat: p.cat, lancement: p.lancement, obs: [] };
      e.nom = p.nom; e.cat = p.cat || e.cat; if (p.lancement) e.lancement = p.lancement;
      if (e.obs.some(x => x.lien === o.lien)) continue;
      e.obs.push({ prix: o.prix, marchand: marchand(`${o.titre} ${o.extrait}`), source: o.source, lien: o.lien, titre: o.titre.slice(0, 140), date: o.date.toISOString() });
      nouveaux++;
    }
  }
  // on garde 90 jours d'historique par produit
  for (const [id, e] of Object.entries(base)) {
    e.obs = e.obs.filter(x => maintenant - Date.parse(x.date) < 90 * 864e5).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(-80);
    if (!e.obs.length) delete base[id];
  }
  await writeFile(fichier, JSON.stringify(base));
  journal.push(`Prix : ${lus}/${FLUX.length} flux de bons plans lus, ${nouveaux} nouveau(x) prix, ${Object.keys(base).length} produit(s) avec un prix`);
  return nouveaux;
}
