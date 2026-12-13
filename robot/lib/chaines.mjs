// VIDEOS YOUTUBE SANS QUOTA : flux RSS publics des chaines tech francophones (config/chaines.json).
// Chaque chaine publie ses 15 dernieres videos dans un flux gratuit et illimite :
//   https://www.youtube.com/feeds/videos.xml?channel_id=UC...
// Le robot entretient une base de videos recentes (site/data/videos.json, aussi affichee sur le site),
// puis rattache a chaque article la video qui parle vraiment du meme sujet (mots-cles puis verification par l'IA).
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; RadarFuturBot/2.0)', 'Accept-Language': 'fr-FR,fr;q=0.9' };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const decoder = t => String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
const VIDES = new Set('les des une un le la de du et en pour avec sur dans par est son ses aux qui que plus nouveau nouvelle nouvelles nouveaux enfin officiel officielle ce cette tout tous comme mais sans sera ont pas test avis prise main video voici notre vrai vraiment meilleur meilleurs 2025 2026 the and new review'.split(' '));
export const motsCles = s => [...new Set(norm(s).replace(/[^a-z0-9+ ]+/g, ' ').split(/\s+/).filter(m => m.length > 2 && !VIDES.has(m) || /\d/.test(m) && m.length > 1))];
const lireJSON = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };

// YouTube refuse parfois les machines de GitHub : on passe alors par le lecteur public Jina (gratuit)
async function lire(url) {
  for (const u of [url, `https://r.jina.ai/${url}`]) {
    try {
      const r = await fetch(u, { headers: { ...UA, ...(u.startsWith('https://r.jina.ai/') ? { 'X-Return-Format': 'html' } : {}) }, signal: AbortSignal.timeout(15000) });
      if (r.ok) { const t = await r.text(); if (t && t.length > 200) return t; }
    } catch { /* essai suivant */ }
  }
  return null;
}

// Identifiant UC... d'une chaine a partir de son @handle (page publique de la chaine), garde en memoire
async function identifiantChaine(handle) {
  const html = await lire(`https://www.youtube.com/${handle.startsWith('@') ? handle : '@' + handle}`);
  const m = html && (html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) || html.match(/"(?:channelId|externalId)":"(UC[\w-]{22})"/));
  return m ? m[1] : '';
}

export async function majVideos({ racine, dossierDonnees, etat, journal, tempsRestant, parPassage = 14 }) {
  const chaines = (await lireJSON(join(racine, 'config/chaines.json'), { chaines: [] })).chaines || [];
  const memo = etat.chaines = etat.chaines || {};
  const fichier = join(dossierDonnees, 'videos.json');
  let base = await lireJSON(fichier, []);
  // une partie des chaines a chaque passage (rotation), pour rester leger
  const ordre = chaines.map(c => ({ ...c, cle: c.handle || c.id })).sort((a, b) => (memo[a.cle]?.lu || 0) - (memo[b.cle]?.lu || 0)).slice(0, parPassage);
  let nouvelles = 0;
  for (const c of ordre) {
    if (!tempsRestant()) break;
    const m = memo[c.cle] = memo[c.cle] || {};
    m.lu = Date.now();
    let id = m.id || (m.idFaux ? '' : c.id);
    if (!id) {
      if ((m.essais || 0) >= 3) continue;
      id = await identifiantChaine(c.handle);
      if (!id) { m.essais = (m.essais || 0) + 1; continue; }
      m.id = id;
    }
    const xml = await lire(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
    if (!xml) {
      m.erreurs = (m.erreurs || 0) + 1;
      // identifiant de la liste faux : on le retrouve a partir du @handle au passage suivant
      if (!m.id && m.erreurs >= 2) { m.idFaux = true; m.erreurs = 0; }
      continue;
    }
    m.erreurs = 0;
    const nomChaine = decoder((xml.match(/<author>\s*<name>([\s\S]*?)<\/name>/) || [])[1]) || c.nom;
    for (const e of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const vid = (e[1].match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1];
      if (!vid) continue;
      const titre = decoder((e[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
      // les « shorts » (moins d'une minute) ne servent pas : leur lien contient /shorts/
      if (/\/shorts\//.test(e[1]) || /#shorts/i.test(titre)) continue;
      const date = (e[1].match(/<published>([^<]+)<\/published>/) || [])[1] || '';
      const description = decoder((e[1].match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1]).slice(0, 300);
      const vues = Number((e[1].match(/<media:statistics views="(\d+)"/) || [])[1]) || 0;
      const i = base.findIndex(v => v.id === vid);
      const v = { id: vid, titre, chaine: nomChaine, theme: c.theme || '', date, description, vues };
      if (i >= 0) base[i] = { ...base[i], ...v }; else { base.push(v); nouvelles++; }
    }
  }
  // on garde 90 jours, 2 000 videos au plus
  base = base.filter(v => Date.now() - Date.parse(v.date || 0) < 90 * 864e5).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 2000);
  await writeFile(fichier, JSON.stringify(base) + '\n');
  const lues = ordre.filter(c => memo[c.cle]?.lu && !memo[c.cle]?.erreurs && (memo[c.cle]?.id || c.id)).length;
  journal.push(`Vidéos : ${lues}/${ordre.length} chaîne(s) lue(s), ${nouvelles} nouvelle(s) vidéo(s), ${base.length} en base`);
  return base;
}

// Candidats pour un article : les mots importants (surtout les noms de produits et les numeros de modele)
// doivent se retrouver dans le titre ou la description de la video.
export function candidatsVideo(article, base, produits = []) {
  const motsArticle = motsCles(`${article.titre} ${article.titreOriginal || ''}`);
  const clesProduits = (produits || []).map(p => motsCles(`${p.marque || ''} ${p.nom || ''}`)).filter(m => m.length);
  const dateArticle = Date.parse(article.date || 0) || Date.now();
  return base.map(v => {
    const t = new Set(motsCles(`${v.titre} ${v.description.slice(0, 150)}`)), titre = new Set(motsCles(v.titre));
    let score = 0;
    // un produit cite : tous ses mots (dont le numero de modele) doivent etre dans le titre de la video
    for (const k of clesProduits) if (k.filter(m => m.length > 1).every(m => titre.has(m))) score += 6;
    const communs = motsArticle.filter(m => t.has(m));
    score += communs.length + communs.filter(m => /\d/.test(m)).length * 2;
    // une video bien plus ancienne que l'article parle rarement de la meme actualite
    const ecart = Math.abs(dateArticle - Date.parse(v.date || 0)) / 864e5;
    if (ecart > 30) score -= 2;
    return { v, score, communs: communs.length };
  }).filter(x => x.score >= 4 && x.communs >= 2).sort((a, b) => b.score - a.score).slice(0, 5).map(x => x.v);
}
