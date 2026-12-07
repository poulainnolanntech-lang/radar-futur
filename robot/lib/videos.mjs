// Video YouTube liee a l'article (YouTube Data API v3, cle gratuite YOUTUBE_API_KEY).
// Une recherche coute 100 unites, la lecture des details 1 unite : le quota gratuit (10 000/jour) permet ~90 recherches par jour.
// Regles : video EN FRANCAIS uniquement, et qui parle vraiment du sujet de l'article. Sinon, pas de video.
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const VIDES = new Set('les des une un le la de du et en pour avec sur dans par est son ses aux qui que plus nouveau nouvelle nouvelles nouveaux enfin officiel officielle ce cette tout tous comme mais sans sera ont pas'.split(' '));
const MOTS_FR = /\b(les|des|une|est|avec|pour|dans|sur|nouveau|nouvelle|enfin|prise en main|test|meilleur|avis|voici|c'est)\b/;
const MOTS_EN = /\b(the|with|review|unboxing|hands[- ]on|first look|vs|best|new|is|and|this|you)\b/;

const motsDe = s => norm(s).replace(/[^a-z0-9+ ]+/g, ' ').split(/\s+/).filter(m => m.length > 2 && !VIDES.has(m));
const enFrancais = v => {
  const langue = norm(v.snippet?.defaultAudioLanguage || v.snippet?.defaultLanguage || '');
  if (langue) return langue.startsWith('fr');
  // langue non declaree : on regarde le titre et la description
  const t = norm(`${v.snippet?.title} ${String(v.snippet?.description || '').slice(0, 300)}`);
  const fr = (t.match(new RegExp(MOTS_FR, 'g')) || []).length, en = (t.match(new RegExp(MOTS_EN, 'g')) || []).length;
  return fr >= 2 && fr > en;
};

// verifierIA(article, candidats) -> index du bon candidat ou -1 (optionnel)
export async function chercherVideo(article, { produits = [], verifierIA = null } = {}) {
  const cle = process.env.YOUTUBE_API_KEY;
  const produit = (produits || []).map(p => p?.nom).find(n => n && n.length > 3);
  const motsTitre = motsDe(article.titre).slice(0, 6);
  const q = produit || motsTitre.slice(0, 5).join(' ');
  if (!q) return null;
  const params = new URLSearchParams({
    part: 'snippet', type: 'video', maxResults: '8', q, videoEmbeddable: 'true', safeSearch: 'strict',
    relevanceLanguage: 'fr', regionCode: 'FR', key: cle
  });
  const rep = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, { signal: AbortSignal.timeout(15000) });
  if (!rep.ok) throw new Error(`recherche impossible (${rep.status})`);
  const ids = ((await rep.json()).items || []).map(it => it.id?.videoId).filter(id => /^[\w-]{11}$/.test(id || ''));
  if (!ids.length) return null;
  // details (langue declaree, duree) : 1 unite
  const det = await fetch(`https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({ part: 'snippet,contentDetails', id: ids.join(','), key: cle })}`, { signal: AbortSignal.timeout(15000) });
  if (!det.ok) return null;
  const videos = ((await det.json()).items || []).filter(v => {
    const s = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(v.contentDetails?.duration || '') || [];
    const sec = (+s[1] || 0) * 3600 + (+s[2] || 0) * 60 + (+s[3] || 0);
    return sec >= 60 && sec <= 40 * 60 && enFrancais(v);     // ni « shorts », ni lives de plusieurs heures
  });
  // pertinence : le titre de la video doit reprendre le produit, ou au moins 2 mots importants du titre de l'article
  const clesProduit = produit ? motsDe(produit) : [];
  const pertinentes = videos.filter(v => {
    const t = norm(v.snippet.title);
    if (clesProduit.length) return clesProduit.every(m => t.includes(m));
    return motsTitre.filter(m => t.includes(m)).length >= Math.min(2, motsTitre.length);
  }).slice(0, 5);
  if (!pertinentes.length) return null;
  if (verifierIA) {
    try {
      const i = await verifierIA(article, pertinentes.map(v => ({ titre: v.snippet.title, chaine: v.snippet.channelTitle, description: String(v.snippet.description || '').slice(0, 200) })));
      return Number.isInteger(i) && i >= 0 && pertinentes[i] ? pertinentes[i].id : null;
    } catch { /* IA indisponible : on garde le controle par mots */ }
  }
  return pertinentes[0].id;
}
