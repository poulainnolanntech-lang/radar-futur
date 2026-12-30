// Lecture des flux RSS 2.0 et Atom, sans bibliotheque externe.
import { texteBrut, decoderEntites } from './texte.mjs';

function balise(xml, noms) {
  for (const nom of noms) {
    const re = new RegExp(`<${nom}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${nom}>`, 'i');
    const m = xml.match(re);
    if (m && m[1].trim()) return m[1].trim();
  }
  return '';
}

function lienAtom(xml) {
  const liens = [...xml.matchAll(/<link\b([^>]*?)\/?>/gi)].map(m => m[1]);
  const attr = (s, a) => (s.match(new RegExp(`${a}\\s*=\\s*["']([^"']+)["']`, 'i')) || [])[1];
  const alt = liens.find(l => !attr(l, 'rel') || attr(l, 'rel') === 'alternate');
  return alt ? decoderEntites(attr(alt, 'href') || '') : '';
}

function lireDate(s) {
  if (!s) return null;
  const d = new Date(texteBrut(s));
  return isNaN(d) ? null : d;
}

// Beaucoup de sites refusent que le robot ouvre leurs pages, mais donnent la photo de l'article dans leur flux.
// WordPress y met une vignette (« photo-105x55.jpg ») : sans la taille, c'est l'adresse de la photo entière.
export function photosDuFlux(b) {
  const vues = new Set(), res = [];
  const ajouter = (u, alt = '') => {
    u = decoderEntites(String(u || '')).trim().replace(/^http:/, 'https:'); if (!/^https:\/\//.test(u) || /logo|avatar|gravatar|emoji|pixel|feedburner|1x1|\.svg|\.gif(\?|$)/i.test(u)) return;
    const entiere = u.replace(/-\d{2,4}x\d{2,4}(?=\.(?:jpe?g|png|webp|avif)(?:\?|$))/i, '');
    for (const x of [entiere, u]) if (!vues.has(x)) { vues.add(x); res.push({ url: x, alt, principale: true }); }
  };
  for (const m of b.matchAll(/<(?:media:content|media:thumbnail|enclosure)\b([^>]*)>/gi)) {
    const url = (m[1].match(/\burl=["']([^"']+)["']/i) || [])[1], type = (m[1].match(/\b(?:type|medium)=["']([^"']+)["']/i) || [])[1] || '';
    if (url && (!type || /^image/i.test(type))) ajouter(url);
  }
  const corps = decoderEntites(balise(b, ['content:encoded', 'description', 'content', 'summary']).replace(/<!\[CDATA\[|\]\]>/g, ''));
  for (const m of [...corps.matchAll(/<img\b[^>]*?\bsrc=["']([^"']+)["'][^>]*>/gi)].slice(0, 2)) ajouter(m[1]);
  return res.slice(0, 5);
}

export function lireFlux(xml) {
  const estAtom = /<feed\b[^>]*xmlns=["']http:\/\/www\.w3\.org\/2005\/Atom/i.test(xml) && !/<item\b/i.test(xml);
  const blocs = estAtom
    ? [...xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)].map(m => m[0])
    : [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map(m => m[0]);

  return blocs.map(b => {
    const titre = texteBrut(balise(b, ['title']));
    let lien = estAtom ? lienAtom(b) : texteBrut(balise(b, ['link']));
    if (!lien) {
      const guid = texteBrut(balise(b, ['guid', 'id']));
      if (/^https?:\/\//.test(guid)) lien = guid;
    }
    const date = lireDate(balise(b, ['pubDate', 'published', 'dc:date', 'updated']));
    const extrait = texteBrut(balise(b, ['description', 'summary', 'content:encoded', 'content']));
    return { titre, lien: lien.trim(), date, extrait, photos: photosDuFlux(b) };
  }).filter(a => a.titre && /^https?:\/\//.test(a.lien));
}
