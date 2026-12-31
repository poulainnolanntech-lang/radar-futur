// SORTI, ANNONCÉ, RUMEUR OU INEXISTANT
// Un produit pas encore sorti n'a pas de note, et une date mal lue ne doit pas faire passer un produit en vente pour une rumeur
// (l'iPhone Duo, testé par sept médias, était affiché « pas encore sorti »).
import { autreVersion, sansAccents } from '../../assistant/enquete.mjs';

const mots = t => sansAccents(String(t || '')).toLowerCase().match(/[a-z]+|\d+/g) || [];
const TEST = /\btests?\b|\breview\b|notre avis|avis complet|j.ai test[ée]|on a test[ée]|à l.essai/i, PAS_TEST = /rumeur|rumor|fuite|leak|concept|benchmark|tests? internes?/i;

// Combien de médias différents ont eu ce modèle précis en main
export const mediasQuiOntTeste = f => {
  const nom = mots(f.nom).filter(m => !mots(f.marque).includes(m) || mots(f.nom).length < 3);
  return new Set((f.sources || []).filter(s => { const t = String(s.titre || ''); return TEST.test(t) && !PAS_TEST.test(t) && !autreVersion(f.nom, t) && nom.every(m => mots(t).join('').includes(m)); }).map(s => sansAccents(s.nom || ''))).size;
};
// « Samsung Galaxy S28 Ultra » : la famille « samsung galaxy s », le numéro 28
export const numero = n => { const m = String(n).match(/^(.*?[a-z])\s?(\d{1,2})\b/i); return m ? [m[1].toLowerCase().trim(), +m[2]] : null; };

const FAMILLES_NUMEROTEES = ['smartphone', 'tablette', 'montre', 'ecouteurs'];

// Range les fiches d'un rayon. Renvoie les identifiants des produits qui n'existent pas : deux générations d'avance sur le dernier sorti, et aucune date nulle part.
export function classerSorties(cat, liste, mois = new Date().toISOString().slice(0, 7)) {
  const max = {}, absents = [], numerote = FAMILLES_NUMEROTEES.includes(cat);
  for (const f of liste) { const s = String(f.specs?.sortie || ''); if (s && !/^20\d{2}(-(0[1-9]|1[0-2]))?$/.test(s)) delete f.specs.sortie; }
  for (const f of liste) { const k = numero(f.nom), s = String(f.specs?.sortie || ''); if (k && (s && s <= mois || mediasQuiOntTeste(f) >= 3)) max[k[0]] = Math.max(max[k[0]] || 0, k[1]); }
  for (const f of liste) {
    const s = String(f.specs?.sortie || ''), k = numerote && numero(f.nom), teste = mediasQuiOntTeste(f) >= 3, an = mois.slice(0, 4), flou = !s || s === an, futur = s && (s.length === 4 ? s > an : s > mois);
    // le 1er janvier, « 2027 » ou « 2027-01 » ne veut pas encore dire « en vente » : il faut une date passée, une annonce ou des tests
    const encore = f.aVenir && (flou || s === mois || f.officiel === false), rumeur = f.officiel === false && flou && !f.prixSource;
    const jamaisSorti = !s && !f.specs?.prix && !(f.notesPresse || []).length && k && max[k[0]] && k[1] > max[k[0]];
    if (teste && futur) delete f.specs.sortie;   // la date lue est fausse : elle sera cherchée à nouveau
    f.aVenir = !teste && !!(futur || encore || rumeur || jamaisSorti) || undefined;
    if (f.aVenir) { f.noteAttendue = f.note ?? f.noteAttendue; f.note = null; } else { delete f.officiel; if (f.note === null && f.noteAttendue) f.note = f.noteAttendue; delete f.noteAttendue; }
    if (f.aVenir && !s && !f.officiel && k && max[k[0]] && k[1] > max[k[0]] + 1) absents.push(f.id);
  }
  return absents;
}
