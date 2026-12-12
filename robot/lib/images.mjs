// Illustration des articles :
// 1. image generee par IA (FLUX sur Cloudflare Workers AI, gratuit) si les cles Cloudflare sont presentes ;
// (l'ordre est decide par le robot : image libre de droits si elle correspond vraiment, sinon image IA)
// 3. sinon, le site affiche son illustration automatique.
import { writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { texteBrut } from './texte.mjs';
import { creditCommons } from '../../assistant/enquete.mjs';

const exec = promisify(execFile);

export function generationDisponible() {
  return true;   // Cloudflare si ses cles existent, sinon Pollinations (gratuit, sans compte)
}

const pause = ms => new Promise(r => setTimeout(r, ms));
let dernierPollinations = 0;
// Pollinations : point d'acces anonyme et gratuit, limite a environ une image toutes les 15 secondes.
async function genererPollinations(article, prompt, dossierImages) {
  const attente = dernierPollinations + 16000 - Date.now();
  if (attente > 0) await pause(attente);
  dernierPollinations = Date.now();
  const texte = `${prompt}. Photorealistic, high detail, no text, no watermark`.slice(0, 600);
  const seed = Math.abs([...article.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % 100000;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(texte)}?width=1024&height=576&model=flux&nologo=true&seed=${seed}`;
  const rep = await fetch(url, { headers: { 'User-Agent': 'RadarFuturBot/2.0' }, signal: AbortSignal.timeout(120000) });
  const type = rep.headers.get('content-type') || '';
  if (!rep.ok || !/^image\//.test(type)) throw new Error(`Pollinations : réponse ${rep.status} ${type}`);
  const octets = Buffer.from(await rep.arrayBuffer());
  if (octets.length < 5000) throw new Error('Pollinations : image vide');
  await mkdir(dossierImages, { recursive: true });
  const brut = join(dossierImages, `${article.id}-brut`), final = join(dossierImages, `${article.id}.jpg`);
  await writeFile(brut, octets);
  try { await exec('convert', [brut, '-resize', '1024x576^', '-gravity', 'center', '-extent', '1024x576', '-quality', '72', '-strip', final]); await unlink(brut); }
  catch { await writeFile(final, octets); await unlink(brut).catch(() => {}); }
  return { url: `images/${article.id}.jpg`, credit: 'Illustration générée par IA (Pollinations, FLUX)', ia: true };
}

// Cloudflare d'abord (quota gratuit quotidien) ; s'il est epuise ou en panne, Pollinations prend le relais.
export async function genererImage(article, prompt, dossierImages, reglages) {
  if (!(process.env.CF_ACCOUNT_ID && process.env.CF_API_TOKEN) || cloudflareEpuise) return genererPollinations(article, prompt, dossierImages);
  try { return await genererCloudflare(article, prompt, dossierImages, reglages); }
  catch (e) { cloudflareEpuise = true; return genererPollinations(article, prompt, dossierImages); }
}
let cloudflareEpuise = false;
async function genererCloudflare(article, prompt, dossierImages, reglages) {
  const modele = reglages.images?.modele || '@cf/black-forest-labs/flux-1-schnell';
  const url = `https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID}/ai/run/${modele}`;
  const rep = await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${process.env.CF_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: `${prompt}. Photorealistic, high detail, no text, no watermark.`, steps: 6 }),
    signal: AbortSignal.timeout(90000)
  });
  const json = await rep.json().catch(() => null);
  const b64 = json?.result?.image;
  if (!rep.ok || !b64) throw new Error(`génération d'image impossible (${rep.status}) ${JSON.stringify(json?.errors || '').slice(0, 120)}`);
  await mkdir(dossierImages, { recursive: true });
  const brut = join(dossierImages, `${article.id}-brut.jpg`);
  const final = join(dossierImages, `${article.id}.jpg`);
  await writeFile(brut, Buffer.from(b64, 'base64'));
  try {
    // Reduit le poids de l'image (ImageMagick est present sur les machines GitHub).
    await exec('convert', [brut, '-resize', '1024x576^', '-gravity', 'center', '-extent', '1024x576', '-quality', '72', '-strip', final]);
    await unlink(brut);
  } catch {
    await writeFile(final, Buffer.from(b64, 'base64'));
    await unlink(brut).catch(() => {});
  }
  return { url: `images/${article.id}.jpg`, credit: 'Illustration générée par IA (FLUX)', ia: true };
}

export async function candidatsCommons(motsCles) {
  const requete = (motsCles || []).filter(Boolean).slice(0, 3).join(' ');
  if (!requete) return [];
  const params = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '8',
    gsrsearch: `${requete} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: '1024', origin: '*'
  });
  try {
    const rep = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
      headers: { 'User-Agent': 'RadarFuturBot/2.0 (site d\'actualite technologique)' },
      signal: AbortSignal.timeout(15000)
    });
    const json = await rep.json();
    const pages = Object.values(json?.query?.pages || {}).sort((x, y) => (x.index || 0) - (y.index || 0));
    const liste = [];
    for (const p of pages) {
      const info = p.imageinfo?.[0];
      const meta = info?.extmetadata || {};
      if (!info || !/image\/(jpeg|png|webp)/.test(info.mime || '')) continue;
      if (info.thumbwidth && info.thumbwidth < 600) continue;
      const licence = texteBrut(meta.LicenseShortName?.value || '');
      if (!licence) continue;
      const auteur = texteBrut(meta.Artist?.value || '').slice(0, 80) || 'Auteur inconnu';
      liste.push({
        url: info.thumburl || info.url, lien: info.descriptionurl, ia: false,
        credit: `${auteur} — ${licence}, via Wikimedia Commons`,
        description: `${(p.title || '').replace(/^File:/, '')} — ${texteBrut(meta.ImageDescription?.value || '').slice(0, 200)}`
      });
    }
    return liste.slice(0, 6);
  } catch { return []; }
}

// Photo principale de la page Wikipedia d'un sujet precis (produit, entreprise, fusee...) : c'est souvent l'objet exact.
export async function candidatsWikipedia(sujets) {
  const liste = [];
  for (const sujet of sujets || []) {
    for (const langue of ['fr', 'en']) {
      try {
        const base = `https://${langue}.wikipedia.org/w/api.php?format=json&origin=*`;
        const s = await (await fetch(`${base}&action=query&list=search&srlimit=1&srsearch=${encodeURIComponent(sujet)}`, { headers: { 'User-Agent': 'RadarFuturBot/2.0' }, signal: AbortSignal.timeout(12000) })).json();
        const titre = s?.query?.search?.[0]?.title; if (!titre) continue;
        const p = await (await fetch(`${base}&action=query&prop=pageimages|extracts&exintro=1&explaintext=1&exchars=200&piprop=thumbnail|name&pithumbsize=1024&titles=${encodeURIComponent(titre)}`, { headers: { 'User-Agent': 'RadarFuturBot/2.0' }, signal: AbortSignal.timeout(12000) })).json();
        const page = Object.values(p?.query?.pages || {})[0];
        if (!page?.thumbnail?.source || page.thumbnail.width < 500 || /\.svg/i.test(page.pageimage || '')) continue;
        const credit = await creditCommons(page.pageimage);   // licence libre obligatoire (sinon l'image n'est pas sur Commons)
        if (!credit) continue;
        liste.push({ url: page.thumbnail.source, lien: credit.lien, ia: false, credit: credit.credit, description: `Photo de la page Wikipédia « ${titre} » — ${page.extract || ''}` });
        break;
      } catch { /* langue suivante */ }
    }
  }
  return liste;
}

// Openverse : moteur d'images libres (Flickr, Wikimedia et d'autres), gratuit et sans cle.
// On ne garde que les licences qui autorisent la reutilisation sur un site.
export async function candidatsOpenverse(motsCles) {
  const requete = (motsCles || []).filter(Boolean).slice(0, 3).join(' ');
  if (!requete) return [];
  const params = new URLSearchParams({ q: requete, page_size: '8', license_type: 'commercial,modification', mature: 'false' });
  try {
    const rep = await fetch(`https://api.openverse.org/v1/images/?${params}`, {
      headers: { 'User-Agent': 'RadarFuturBot/2.0 (site d\'actualite technologique)' }, signal: AbortSignal.timeout(15000)
    });
    if (!rep.ok) return [];
    const json = await rep.json();
    return (json.results || []).filter(r => r.url && (!r.width || r.width >= 600)).slice(0, 6).map(r => ({
      url: r.url, lien: r.foreign_landing_url || r.url, ia: false,
      credit: `${(r.creator || 'Auteur inconnu').slice(0, 80)} — CC ${String(r.license || '').toUpperCase()} ${r.license_version || ''}, via ${r.source || 'Openverse'}`.trim(),
      description: `${r.title || ''} — ${(r.tags || []).map(t => t.name).slice(0, 12).join(', ')}`
    }));
  } catch { return []; }
}

// Supprime les images generees des articles qui ne sont plus sur le site.
export async function nettoyerImages(dossierImages, idsGardes) {
  try {
    for (const f of await readdir(dossierImages)) {
      const id = f.replace(/\.jpg$/, '');
      if (!idsGardes.has(id)) await unlink(join(dossierImages, f));
    }
  } catch { /* dossier absent */ }
}
