// Classement en rubrique et note d'importance (0 a 100).
// La popularite (partages, clics) n'entre JAMAIS dans la note.
import { normaliser, compterMots } from './texte.mjs';

export function choisirRubrique(sujet, rubriques) {
  let meilleure = null, meilleurPoids = 0;
  const texte = normaliser(sujet.articles.map(a => `${a.titre} ${a.titre} ${a.extrait}`).join(' '));
  const langue = sujet.articles[0].source.langue;
  for (const r of rubriques) {
    let poids = compterMots(texte, r.mots, langue);
    if (sujet.articles.some(a => a.source.rubrique === r.id)) poids += 1.5;
    if (poids > meilleurPoids) { meilleurPoids = poids; meilleure = r.id; }
  }
  return { rubrique: meilleurPoids >= 1.5 ? meilleure : null, pertinence: meilleurPoids };
}

export function noter(sujet, pertinence, reglages, maintenant = Date.now()) {
  const articles = sujet.articles;
  const nomsSources = new Set(articles.map(a => a.source.nom));
  const nbSources = nomsSources.size;
  const officiel = articles.some(a => a.source.officiel);
  const fiabiliteMax = Math.max(...articles.map(a => a.source.fiabilite));
  const texte = normaliser(articles.map(a => `${a.titre} ${a.extrait}`).join(' '));
  const langue = articles[0].source.langue;

  const heures = Math.max(0, (maintenant - sujet.date.getTime()) / 36e5);
  const fraicheur = 25 * Math.exp(-heures / 48);                       // 0 a 25
  const fiabilite = (fiabiliteMax / 5) * 20;                           // 0 a 20
  const recoupement = nbSources >= 3 ? 20 : nbSources === 2 ? 12 : 0;  // 0 a 20
  const signaux = Math.min(compterMots(texte, reglages.motsSignauxInnovation, langue), 5);
  const innovation = signaux * 4;                                      // 0 a 20
  const bonusOfficiel = officiel ? 8 : 0;                              // 0 a 8
  const sujetPrecis = Math.min(pertinence, 6) * 1.5;                   // 0 a 9

  const score = Math.round(Math.min(100, fraicheur + fiabilite + recoupement + innovation + bonusOfficiel + sujetPrecis));
  const motsAVerifier = reglages.motsAVerifier.filter(m => texte.includes(normaliser(m)));

  return { score, nbSources, officiel, fiabiliteMax, signaux, motsAVerifier };
}

export function estHorsSujet(article, reglages) {
  const t = normaliser(article.titre);
  return reglages.motsHorsSujet.some(m => t.includes(normaliser(m)));
}
