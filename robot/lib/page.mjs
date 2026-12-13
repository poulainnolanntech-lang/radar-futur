// Lecture de l'article complet sur le site d'origine (texte + videos YouTube).
// Le texte sert seulement a l'IA pour comprendre le sujet : il n'est jamais republie.
import { texteBrut } from './texte.mjs';
import { extraireImages } from './photos.mjs';

export async function lirePage(url) {
  try {
    const rep = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarFuturBot/2.0)', 'Accept': 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(15000),
      redirect: 'follow'
    });
    if (!rep.ok) return null;
    const html = (await rep.text()).slice(0, 1_500_000);
    return { texte: extraireTexte(html), videos: extraireVideos(html), images: extraireImages(html, rep.url || url) };
  } catch {
    return null;
  }
}

export function extraireTexte(html) {
  let zone = html.replace(/<(script|style|noscript|svg|nav|header|footer|aside|form)[\s\S]*?<\/\1>/gi, ' ');
  const article = zone.match(/<article[\s\S]*<\/article>/i);
  if (article) zone = article[0];
  const paragraphes = [...zone.matchAll(/<(p|h2|h3|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map(m => texteBrut(m[2]))
    .filter(t => t.length > 50 && !/cookie|newsletter|abonnez|subscribe|sign up|tous droits|all rights reserved/i.test(t));
  const vus = new Set();
  const uniques = paragraphes.filter(p => !vus.has(p) && vus.add(p));
  return uniques.join('\n').slice(0, 7000);
}

export function extraireVideos(html) {
  const ids = new Set();
  const re = /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/g;
  for (const m of html.matchAll(re)) {
    ids.add(m[1]);
    if (ids.size >= 2) break;
  }
  return [...ids];
}

// HTML brut d'une page (pour y chercher les photos)
export async function lireHtml(url) {
  try {
    const rep = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.6' }, signal: AbortSignal.timeout(12000), redirect: 'follow' });
    if (!rep.ok) return null;
    return (await rep.text()).slice(0, 1_500_000);
  } catch { return null; }
}
