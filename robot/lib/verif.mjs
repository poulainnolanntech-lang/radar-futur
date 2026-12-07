// Verification sur Internet : cherche d'autres medias qui parlent du meme sujet (flux RSS de Google Actualites,
// gratuit et sans cle). Les resultats servent de sources supplementaires que l'IA compare avant d'ecrire.
import { lireFlux } from './rss.mjs';
import { motsSignificatifs, memeSujet } from './texte.mjs';

export async function corroborer(article, maintenant = Date.now()) {
  const fr = article.source.langue === 'fr';
  const requete = article.titre.replace(/[«»"“”:|–—-]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 12).join(' ');
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(requete)}&hl=${fr ? 'fr' : 'en-US'}&gl=${fr ? 'FR' : 'US'}&ceid=${fr ? 'FR:fr' : 'US:en'}`;
  const rep = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (RadarFuturBot)' }, signal: AbortSignal.timeout(12000) });
  if (!rep.ok) return [];
  const xml = await rep.text();
  const items = lireFlux(xml);
  const mots = motsSignificatifs(article.titre);
  const vus = new Set([article.source.nom.toLowerCase()]);
  const trouves = [];
  for (const it of items) {
    // Google Actualites ajoute « - Nom du media » a la fin du titre
    const m = it.titre.match(/^(.*)\s+-\s+([^-]{2,60})$/);
    const titre = m ? m[1].trim() : it.titre, media = m ? m[2].trim() : 'Google Actualités';
    if (vus.has(media.toLowerCase())) continue;
    if (!it.date || Math.abs(maintenant - it.date.getTime()) > 4 * 864e5) continue;
    if (!memeSujet(motsSignificatifs(titre), mots)) continue;
    vus.add(media.toLowerCase());
    trouves.push({ titre, lien: it.lien, date: it.date, extrait: `${titre}. ${it.extrait || ''}`.slice(0, 400), verification: true,
      source: { nom: media, langue: fr ? 'fr' : 'en', fiabilite: 3, officiel: false, rubrique: null } });
    if (trouves.length >= 3) break;
  }
  return trouves;
}
