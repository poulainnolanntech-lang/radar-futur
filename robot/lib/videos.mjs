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
// Recherche SANS quota : la page de resultats de YouTube (donnees ytInitialData), quand la cle est absente ou epuisee.
export async function rechercheYouTubeLibre(q) {
  const rep = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAQ%253D%253D&hl=fr&gl=FR`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Accept-Language': 'fr-FR,fr;q=0.9', 'Cookie': 'CONSENT=YES+cb; SOCS=CAI' },
    signal: AbortSignal.timeout(15000)
  });
  if (!rep.ok) throw new Error(`recherche YouTube libre impossible (${rep.status})`);
  const html = await rep.text();
  const m = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/) || html.match(/ytInitialData"\]\s*=\s*(\{[\s\S]*?\});/);
  if (!m) return [];
  let data; try { data = JSON.parse(m[1]); } catch { return []; }
  const res = [], pile = [data];
  while (pile.length && res.length < 12) {
    const o = pile.pop();
    if (!o || typeof o !== 'object') continue;
    if (o.videoRenderer?.videoId) {
      const v = o.videoRenderer, t = v.lengthText?.simpleText || '';
      const parts = t.split(':').map(Number), sec = parts.reduce((a, b) => a * 60 + (b || 0), 0);
      res.push({ id: v.videoId, titre: (v.title?.runs || []).map(r => r.text).join(''), chaine: (v.ownerText?.runs || [])[0]?.text || '', secondes: sec,
        description: (v.detailedMetadataSnippets?.[0]?.snippetText?.runs || []).map(r => r.text).join('').slice(0, 200) });
      continue;
    }
    for (const k in o) if (o[k] && typeof o[k] === 'object') pile.push(o[k]);
  }
  return res;
}

export async function chercherVideo(article, { produits = [], verifierIA = null, sansCle = false } = {}) {
  const cle = sansCle ? '' : process.env.YOUTUBE_API_KEY;
  if (!cle) {
    const produitL = (produits || []).map(p => p?.nom).find(n => n && n.length > 3);
    const motsT = motsDe(article.titre).slice(0, 6);
    const ql = produitL || motsT.slice(0, 5).join(' ');
    if (!ql) return null;
    const trouvees = (await rechercheYouTubeLibre(ql)).filter(v => v.secondes >= 60 && v.secondes <= 2400);
    const clesP = produitL ? motsDe(produitL) : [];
    const pert = trouvees.filter(v => {
      const t = norm(v.titre);
      if (/\b(the|with|review|unboxing|hands[- ]on|first look)\b/.test(t) && !MOTS_FR.test(t)) return false;   // titre en anglais : on ecarte
      if (clesP.length) return clesP.every(m => t.includes(m));
      return motsT.filter(m => t.includes(m)).length >= Math.min(2, motsT.length);
    }).slice(0, 5);
    if (!pert.length) return null;
    if (verifierIA) {
      try {
        const i = await verifierIA(article, pert.map(v => ({ titre: v.titre, chaine: v.chaine, description: v.description })));
        return Number.isInteger(i) && i >= 0 && pert[i] ? pert[i].id : null;
      } catch { /* controle par mots */ }
    }
    return pert[0].id;
  }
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
