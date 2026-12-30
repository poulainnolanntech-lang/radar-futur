// Vraies photos des articles : on privilegie les photos de presse qui accompagnent le sujet.
//
//  1. la photo principale (og:image) de chaque article source, et les grandes photos du corps de l'article ;
//  2. les photos des autres medias qui couvrent le meme sujet (Bing Actualites : liens directs + vignettes) ;
//  3. la photo de la page Wikipedia du produit ou de l'entreprise ;
//  4. en dernier recours seulement, une recherche d'images Bing sur le nom exact du produit.
//
// Chaque photo est verifiee (elle repond, elle est assez grande) et les doublons sont ecartes
// grace a une empreinte visuelle (dHash 64 bits calcule avec ImageMagick).
import { execFile } from 'node:child_process';
import { texteBrut, decoderEntites, motsSignificatifs, memeSujet } from './texte.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const INTERDITS = /logo|icon|favicon|avatar|sprite|placeholder|default[-_.]|blank|pixel|spacer|banner|banniere|\bpub\b|ads?[-_/]|advert|gravatar|emoji|author|auteur|profil|newsletter|badge|button|bouton|share|social|tracking|1x1|loader|lazy\.|\.svg|\.gif(\?|$)/i;

function absolue(url, base) {
  try { const u = new URL(decoderEntites(String(url).trim()), base); return /^https?:$/.test(u.protocol) ? u.href.replace(/^http:/, 'https:') : ''; } catch { return ''; }
}
const meta = (html, nom) => {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${nom}["'][^>]*content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${nom}["']`, 'i');
  return (html.match(re1) || html.match(re2) || [])[1] || '';
};

// Photos d'une page d'article (HTML deja telecharge)
export function extraireImages(html, urlPage) {
  const res = [];
  const ajouter = (url, alt = '', largeur = 0, principale = false) => {
    if (!url || !String(url).trim()) return;
    const u = absolue(url, urlPage);
    if (u === urlPage) return;
    if (!u || INTERDITS.test(u) || res.some(x => x.url === u)) return;
    if (largeur && largeur < 480) return;
    res.push({ url: u, alt: texteBrut(alt).slice(0, 160), principale });
  };
  ajouter(meta(html, 'og:image:secure_url') || meta(html, 'og:image'), meta(html, 'og:image:alt') || meta(html, 'og:title'), Number(meta(html, 'og:image:width')) || 0, true);
  ajouter(meta(html, 'twitter:image') || meta(html, 'twitter:image:src'), meta(html, 'twitter:image:alt'), 0, true);
  // JSON-LD (NewsArticle.image)
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const pile = [JSON.parse(m[1])];
      while (pile.length) {
        const o = pile.pop();
        if (!o || typeof o !== 'object') continue;
        if (Array.isArray(o)) { pile.push(...o); continue; }
        if (/Article|BlogPosting/i.test(String(o['@type'] || '')) && o.image) {
          for (const im of [].concat(o.image)) ajouter(typeof im === 'string' ? im : im?.url, '', Number(im?.width) || 0, true);
        }
        if (o['@graph']) pile.push(o['@graph']);
      }
    } catch { /* JSON-LD abime */ }
  }
  // Grandes images du corps de l'article
  let zone = html.replace(/<(script|style|noscript|nav|header|footer|aside|form)[\s\S]*?<\/\1>/gi, ' ');
  const art = zone.match(/<article[\s\S]*<\/article>/i); if (art) zone = art[0];
  for (const m of zone.matchAll(/<img\b([^>]+)>/gi)) {
    const a = m[1], attr = n => (a.match(new RegExp(`\\s${n}=["']([^"']+)["']`, 'i')) || [])[1] || '';
    let src = attr('data-src') || attr('data-lazy-src') || attr('data-original') || attr('src');
    const srcset = attr('data-srcset') || attr('srcset');
    if (srcset) {
      const grand = srcset.split(',').map(x => x.trim().split(/\s+/)).map(([u, w]) => [u, parseInt(w) || 0]).sort((x, y) => y[1] - x[1])[0];
      if (grand && grand[1] >= 600) src = grand[0];
    }
    if (!src || src.startsWith('data:')) continue;
    const largeur = Number(attr('width')) || 0;
    if (largeur && largeur < 480) continue;
    ajouter(src, attr('alt'), largeur);
    if (res.length >= 10) break;
  }
  return res;
}

// Autres medias qui parlent du meme sujet (Bing Actualites, flux RSS : liens directs vers les articles)
export async function bingActualites(requete, langue = 'fr') {
  const marche = langue === 'fr' ? 'fr-FR' : 'en-US';
  try {
    const rep = await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(requete)}&format=rss&setmkt=${marche}&setlang=${langue}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
    if (!rep.ok) return [];
    const xml = await rep.text();
    const res = [];
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const b = m[1], champ = n => texteBrut((b.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)<\\/${n}>`)) || [])[1] || '');
      let lien = decoderEntites(champ('link'));
      const vrai = lien.match(/[?&]url=([^&]+)/); if (vrai) { try { lien = decodeURIComponent(vrai[1]); } catch { continue; } }
      let vignette = decoderEntites(champ('News:Image')).replace(/^http:/, 'https:');
      if (vignette) vignette = vignette.replace(/&pid=News.*$/, '') + '&w=1200&h=675&c=7&rs=1&pid=News';
      res.push({ titre: champ('title'), lien, media: champ('News:Source') || (() => { try { return new URL(lien).hostname.replace(/^www\./, ''); } catch { return 'Presse'; } })(), vignette });
    }
    return res.filter(x => x.titre && /^https?:\/\//.test(x.lien));
  } catch { return []; }
}

// Recherche d'images Bing (dernier recours, pour un nom de produit precis)
export async function bingImages(requete, n = 6) {
  try {
    const rep = await fetch(`https://www.bing.com/images/search?q=${encodeURIComponent(requete)}&qft=+filterui:imagesize-large+filterui:photo-photo&form=IRFLTR&setlang=fr&cc=FR`, { headers: { 'User-Agent': UA, 'Accept-Language': 'fr-FR,fr;q=0.9' }, signal: AbortSignal.timeout(12000) });
    if (!rep.ok) return [];
    const html = await rep.text();
    const res = [];
    for (const m of html.matchAll(/\sm="(\{[^"]+\})"/g)) {
      try {
        const o = JSON.parse(decoderEntites(m[1]));
        if (o.murl && !INTERDITS.test(o.murl)) res.push({ url: o.murl.replace(/^http:/, 'https:'), lien: o.purl || o.murl, titre: texteBrut(o.t || ''), media: (() => { try { return new URL(o.purl).hostname.replace(/^www\./, ''); } catch { return 'Web'; } })() });
      } catch { /* entree illisible */ }
      if (res.length >= n) break;
    }
    return res;
  } catch { return []; }
}

// La recherche d'images repond parfois tout autre chose que la question (paysages, chats, portraits) : une photo trouvee ainsi
// ne reste que si son adresse, sa page ou sa legende nomme le sujet de l'article.
const simple = t => { let x = String(t || ''); try { x = decodeURIComponent(x); } catch { /* adresse mal codee */ } return x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
const BANALS = new Set('dans pour avec sans sous plus moins vers chez entre contre apres avant face leur leurs cette votre notre tout tous toute toutes comme mais fait faire etre sont peut quand encore premier premiere premiers nouveau nouvelle nouveaux les des une aux ses son sur par est pas qui que ces nos vos fin ans mois jour deux trois the and for with from this that how what new images image photo photos search news html article media test avis prix 2025 2026 2027'.split(' '));
const SIGLES = new Set(['byd', 'bmw', 'amd', 'ibm', 'dji', 'kia', 'tcl', 'sfr', 'aws', 'ios', 'gta', 'tsmc']);
export function photoDansLeSujet(textes, photo, legende = '') {
  const cible = simple(`${photo.url} ${photo.lien} ${legende}`), entiers = new Set(cible.split(/[^a-z0-9]+/));
  const mots = [...new Set(simple(textes.filter(Boolean).join(' ')).split(/[^a-z0-9]+/))].filter(m => m.length >= 3 && !BANALS.has(m) || /\d/.test(m) && /[a-z]/.test(m));
  let points = 0;
  for (const m of mots) if (m.length >= 5 ? cible.includes(m) : entiers.has(m)) points += m.length >= 4 || /\d/.test(m) || SIGLES.has(m) ? 2 : 1;
  return points >= 2;
}
// Une photo de recherche se reconnait a son credit (un nom de domaine) et a sa page, qui n'est pas une source de l'article.
export function retirerPhotosHorsSujet(a) {
  const sujet = [a.titre, a.titreOriginal, a.sujetWikipedia, a.sujet], pages = new Set((a.sources || []).map(s => s.url));
  const bonne = p => !p || p.ia || pages.has(p.lien) || !/^Photo : [\w.-]+\.[a-z]{2,}$/i.test(p.credit || '') || photoDansLeSujet(sujet, p);
  const toutes = [a.image, ...(a.galerie || [])].filter(Boolean), gardees = toutes.filter(bonne);
  if (gardees.length === toutes.length) return 0;
  const [image, ...galerie] = gardees;
  if (image) a.image = image; else delete a.image;
  if (a.galerie) a.galerie = galerie;
  return toutes.length - gardees.length;
}

// Telecharge la photo (directement, sinon via le proxy d'images gratuit wsrv.nl), verifie sa taille
// et calcule son empreinte visuelle. Renvoie null si la photo est inutilisable.
export async function analyserPhoto(url) {
  for (const adresse of [url, `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=1400&we`]) {
    try {
      const rep = await fetch(adresse, { headers: { 'User-Agent': UA, 'Accept': 'image/avif,image/webp,image/*,*/*;q=0.8', 'Referer': (() => { try { return new URL(url).origin + '/'; } catch { return ''; } })() }, signal: AbortSignal.timeout(15000) });
      if (!rep.ok || !/^image\//.test(rep.headers.get('content-type') || '')) continue;
      const octets = Buffer.from(await rep.arrayBuffer());
      if (octets.length < 9000) continue;
      const infos = await dimensionsEtEmpreinte(octets);
      if (!infos) return { largeur: 0, hauteur: 0, empreinte: '' };   // ImageMagick absent : on garde la photo sans controle
      if (infos.largeur < 560 || infos.hauteur < 300 || infos.largeur / infos.hauteur > 3.2 || infos.hauteur / infos.largeur > 1.6) return null;
      return infos;
    } catch { /* essai suivant */ }
  }
  return null;
}

async function dimensionsEtEmpreinte(octets) {
  try {
    const lancer = (args) => new Promise((resolve, reject) => {
      const p = execFile('convert', args, { encoding: 'buffer', maxBuffer: 1 << 20, timeout: 15000 }, (e, out) => e ? reject(e) : resolve(out));
      p.stdin.end(octets);
    });
    const dims = String(await lancer(['-[0]', '-format', '%w %h', 'info:'])).trim().split(/\s+/).map(Number);
    const gris = await lancer(['-[0]', '-colorspace', 'gray', '-resize', '9x8!', '-depth', '8', 'gray:-']);
    let bits = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += gris[y * 9 + x] > gris[y * 9 + x + 1] ? '1' : '0';
    const mire = await lancer(['-[0]', '-background', 'white', '-flatten', '-colorspace', 'gray', '-resize', '320x180!', '-depth', '8', 'gray:-']);
    return { largeur: dims[0], hauteur: dims[1], empreinte: bits, ...(pageDeTexte(mire) ? { texte: true } : {}) };
  } catch { return null; }
}
// Capture d'écran d'une page de texte : un fond uni sur plus de la moitié de l'image, et des lignes entières de petits contrastes.
// (mesuré : pages de texte fond 59-85 %, lignes 33-62 % ; vraies photos fond 10-43 % ; dessins de produits lignes 0-13 %)
export function pageDeTexte(g, L = 320, H = 180) {
  if (g.length !== L * H) return false;
  const h = new Array(256).fill(0); for (const v of g) h[v]++;
  let fond = 0; for (let i = 0; i < 256; i++) { let n = 0; for (let k = Math.max(0, i - 6); k <= Math.min(255, i + 6); k++) n += h[k]; fond = Math.max(fond, n); }
  if (fond / g.length < 0.5) return false;
  let lignes = 0, traits = 0;
  for (let y = 0; y < H; y++) { let n = 0; for (let x = 0; x < L - 1; x++) if (Math.abs(g[y * L + x] - g[y * L + x + 1]) > 28) n++; traits += n; if (n >= 24) lignes++; }
  return lignes / H >= 0.3 && traits / g.length >= 0.08;
}
const distance = (a, b) => { if (!a || !b || a.length !== b.length) return 64; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };

// Rassemble et verifie les photos d'un article.
//  pages : [{ source: {nom, url}, html }] deja lues ; titre : titre original ; langue : fr/en
//  options.lirePage(url) -> html ; options.interdites : Set d'URL d'images « par defaut » des sites
export async function photosArticle({ titre, sourcesLues = [], sujets = [], langue = 'fr', interdites = new Set(), lireHtml, max = 7, wiki = [] }) {
  const candidats = [];
  const pousser = (url, credit, lien, rang, alt = '') => { if (url && !interdites.has(url) && !candidats.some(c => c.url === url)) candidats.push({ url, credit, lien, rang, alt }); };
  // 1. les sources de l'article
  for (const [i, s] of sourcesLues.entries()) {
    const images = s.images || (s.html ? extraireImages(s.html, s.url) : []);
    for (const [k, im] of images.entries()) pousser(im.url, `Photo : ${s.nom}`, s.url, (im.principale ? 0 : 3) + i * 0.1 + k * 0.01, im.alt);
  }
  // 2. les autres medias qui couvrent le sujet
  const mots = motsSignificatifs(titre);
  const actus = (await bingActualites(titre.split(/\s+/).slice(0, 14).join(' '), langue)).filter(x => memeSujet(motsSignificatifs(x.titre), mots) && !sourcesLues.some(s => s.url === x.lien)).slice(0, 4);
  const pages = await Promise.all(actus.map(x => lireHtml(x.lien).catch(() => null)));
  actus.forEach((x, i) => {
    const ims = pages[i] ? extraireImages(pages[i], x.lien) : [];
    const p = ims.find(im => im.principale) || ims[0];
    if (p) pousser(p.url, `Photo : ${x.media}`, x.lien, 1 + i * 0.1, x.titre);
    else if (x.vignette) pousser(x.vignette, `Photo : ${x.media}`, x.lien, 1.5 + i * 0.1, x.titre);
  });
  // 3. Wikipedia (produit, entreprise) deja trouve par le robot
  for (const w of wiki) pousser(w.url, w.credit, w.lien, 2, w.description || '');
  // 4. dernier recours : recherche d'images sur le nom exact du produit
  if (candidats.filter(c => c.rang < 2).length === 0 && sujets[0]) {
    for (const [i, b] of (await bingImages(sujets[0], 12)).filter(b => photoDansLeSujet([sujets[0]], b, b.titre)).slice(0, 5).entries()) pousser(b.url, `Photo : ${b.media}`, b.lien, 4 + i * 0.1, b.titre);
  }
  candidats.sort((a, b) => a.rang - b.rang);
  // verification + doublons
  const gardees = [];
  for (let i = 0; i < candidats.length && gardees.length < max; i += 4) {
    const lot = candidats.slice(i, i + 4);
    const infos = await Promise.all(lot.map(c => analyserPhoto(c.url)));
    lot.forEach((c, k) => {
      const inf = infos[k];
      if (!inf || gardees.length >= max) return;
      if (inf.empreinte && gardees.some(g => distance(g.empreinte, inf.empreinte) <= 10)) return;
      gardees.push({ ...c, empreinte: inf.empreinte, largeur: inf.largeur, hauteur: inf.hauteur, texte: inf.texte });
    });
  }
  gardees.sort((a, b) => !!a.texte - !!b.texte);   // une capture de texte ne passe devant que s'il n'y a rien d'autre
  return gardees.map(({ url, credit, lien, largeur, hauteur, empreinte, texte }) => ({ url, credit, lien, ia: false, ...(largeur ? { largeur, hauteur } : {}), ...(texte ? { texte: true } : {}), empreinte }));
}

/* Aucun article sans image. À défaut de photo de presse : celle du produit cité (notre catalogue), sinon celle d'un autre article
   qui parle du même sujet, choisie sur les mots rares en commun. Rien n'est inventé : le crédit d'origine reste, avec « archive ». */
export function photosDeReserve(articles, catalogue = []) {
  const net = t => simple(t).replace(/[^a-z0-9]+/g, ' ').trim(), liste = Array.isArray(catalogue) ? catalogue : [];
  const mots = a => new Set(net([a.titre, a.titreOriginal, a.sujetWikipedia, ...(a.produitsCites || []).map(p => p.nom)].join(' ')).split(' ').filter(m => (m.length > 2 || /\d/.test(m)) && !BANALS.has(m)));
  const bonnes = articles.filter(a => a.image?.url && !a.image.texte && !a.image.ia && !a.image.archive), freq = {};
  const sacs = new Map(articles.map(a => [a, mots(a)])); for (const m of sacs.values()) for (const x of m) freq[x] = (freq[x] || 0) + 1;
  const servies = {}; let n = 0;
  for (const a of articles) if (a.image?.archive) servies[a.image.url] = (servies[a.image.url] || 0) + 1;
  for (const a of articles) {
    if (a.image?.url) continue;
    const noms = (a.produitsCites || []).map(p => net(p.nom)).filter(Boolean);
    const fiche = noms.length && liste.find(f => f.image && noms.some(x => net(f.nom) === x || net(f.nom).endsWith(' ' + x)));
    if (fiche && (servies[fiche.image] || 0) < 3) { a.image = { url: fiche.image, credit: `Photo : ${fiche.nom}`, lien: '', ia: false, archive: true }; servies[fiche.image] = (servies[fiche.image] || 0) + 1; n++; continue; }
    const ici = sacs.get(a), wiki = net(a.sujetWikipedia); let mieux = null, top = 0;
    for (const b of bonnes) {
      if ((servies[b.image.url] || 0) >= 2) continue;
      let p = 0; for (const m of sacs.get(b)) if (ici.has(m)) p += Math.log(articles.length / freq[m]) * (/\d/.test(m) ? .6 : 1);
      if (wiki && wiki === net(b.sujetWikipedia)) p += 5; if (a.rubrique === b.rubrique) p += 1.2;
      p -= Math.min(2, Math.abs(Date.parse(a.date) - Date.parse(b.date)) / 864e5 / 10);
      if (p > top) { top = p; mieux = b; }
    }
    if (mieux && top >= 10.5) { const { largeur, hauteur, url, credit, lien } = mieux.image; a.image = { url, credit, lien, ia: false, archive: true, ...(largeur ? { largeur, hauteur } : {}) }; servies[url] = (servies[url] || 0) + 1; n++; }
  }
  return n;
}
