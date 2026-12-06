// Outils de traitement du texte : nettoyage HTML, normalisation, similarite.
import { createHash } from 'node:crypto';

const ENTITES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—',
  eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç',
  ocirc: 'ô', ucirc: 'û', ugrave: 'ù', icirc: 'î', iuml: 'ï', euml: 'ë',
  Eacute: 'É', Agrave: 'À', laquo: '«', raquo: '»', euro: '€', copy: '©', reg: '®', trade: '™'
};

export function decoderEntites(s = '') {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => (n in ENTITES ? ENTITES[n] : m));
}

function safeChar(code) {
  try { return String.fromCodePoint(code); } catch { return ''; }
}

// Retire les balises HTML et les espaces superflus.
export function texteBrut(html = '') {
  let s = html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ');
  s = s.replace(/<br\s*\/?>|<\/p>/gi, ' ');
  s = s.replace(/<[^>]+>/g, ' ');
  s = decoderEntites(decoderEntites(s)); // certains flux encodent deux fois
  s = s.replace(/<[^>]+>/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

// Minuscules, sans accents, ponctuation remplacee par des espaces.
export function normaliser(s = '') {
  return ' ' + s.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim() + ' ';
}

export function contientMot(texteNormalise, mot, langue) {
  const m = normaliser(mot);
  // Les mots tres courts (ai, ev...) sont ambigus en francais ("j'ai").
  if (langue === 'fr' && m.trim().length <= 2) return false;
  return texteNormalise.includes(m);
}

export function compterMots(texteNormalise, mots, langue) {
  let n = 0;
  for (const mot of mots) if (contientMot(texteNormalise, mot, langue)) n += mot.includes(' ') ? 2 : 1;
  return n;
}

const MOTS_VIDES = new Set(('les des une est pour par dans sur avec qui que son ses aux ces cette plus pas nous vous leur leurs mais comme tout tous elle ils sont ete etre fait faire peut entre apres avant sans sous chez lors dont quand alors aussi ainsi encore deja tres bien moins '
  + 'the and for with that this from are was were has have had its into over than then they them their will would can could new how why what when your about after more most just also out not but all one two now year years says said')
  .split(' '));

export function motsSignificatifs(titre) {
  return new Set(normaliser(titre).split(' ').filter(m => m.length >= 3 && !MOTS_VIDES.has(m)));
}

// Deux titres parlent-ils du meme sujet ?
export function memeSujet(a, b) {
  if (!a.size || !b.size) return false;
  let commun = 0;
  for (const m of a) if (b.has(m)) commun++;
  const jaccard = commun / (a.size + b.size - commun);
  const inclusion = commun / Math.min(a.size, b.size);
  return jaccard >= 0.5 || (commun >= 3 && inclusion >= 0.6);
}

// Adresse sans parametres de suivi, pour reperer les doublons.
export function urlCanonique(u) {
  try {
    const url = new URL(u.trim());
    url.hash = '';
    for (const k of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_|ref$|source$|xtor)/i.test(k)) url.searchParams.delete(k);
    }
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
    let s = url.toString();
    if (s.endsWith('/')) s = s.slice(0, -1);
    return s.replace(/^http:/, 'https:');
  } catch {
    return u.trim();
  }
}

export function identifiant(s) {
  return createHash('sha1').update(s).digest('hex').slice(0, 10);
}

export function couper(s, max) {
  if (s.length <= max) return s;
  const coupe = s.slice(0, max);
  const dernierEspace = coupe.lastIndexOf(' ');
  return coupe.slice(0, dernierEspace > max * 0.6 ? dernierEspace : max).replace(/[,;:.\s]+$/, '') + '…';
}
