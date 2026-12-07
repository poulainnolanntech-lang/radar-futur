// Video YouTube explicative liee a l'article (YouTube Data API v3, cle gratuite YOUTUBE_API_KEY).
// Une recherche coute 100 unites : le quota gratuit (10 000/jour) permet environ 100 recherches par jour.
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export async function chercherVideo(article, motsCles = []) {
  const mots = (motsCles || []).map(String).filter(Boolean).slice(0, 3);
  if (!mots.length) return null;
  const params = new URLSearchParams({
    part: 'snippet', type: 'video', maxResults: '5', q: mots.join(' '),
    videoEmbeddable: 'true', safeSearch: 'strict', relevanceLanguage: 'fr', videoDuration: 'medium',
    key: process.env.YOUTUBE_API_KEY
  });
  const rep = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, { signal: AbortSignal.timeout(15000) });
  if (!rep.ok) throw new Error(`recherche impossible (${rep.status})`);
  const json = await rep.json();
  // On garde la premiere video dont le titre ou la description reprend au moins un mot-cle
  const cles = mots.flatMap(m => norm(m).split(/\s+/)).filter(m => m.length > 2);
  for (const it of json.items || []) {
    const id = it.id?.videoId;
    const texte = norm(`${it.snippet?.title} ${it.snippet?.description}`);
    const touches = new Set(cles.filter(c => texte.includes(c))).size;
    if (id && /^[\w-]{11}$/.test(id) && touches >= Math.min(2, new Set(cles).size)) return id;
  }
  return null;
}
