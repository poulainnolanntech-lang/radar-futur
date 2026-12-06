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
    return { titre, lien: lien.trim(), date, extrait };
  }).filter(a => a.titre && /^https?:\/\//.test(a.lien));
}
