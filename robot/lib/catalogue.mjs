// CATALOGUE DES PRODUITS (comparateur et Labo IA)
// Une base de fiches produits rangees par categorie, enrichie petit a petit a chaque passage du robot :
//  - produits de depart (config/produits-depart.json),
//  - produits cites dans les articles du site,
//  - produits cites dans les classements et tests de la presse (Google Actualites, une categorie par passage),
//  - puis rafraichissement des fiches les plus anciennes.
// Fichiers ecrits : site/data/catalogue/index.json (liste legere) et site/data/catalogue/<categorie>.json (fiches completes).
import { bingImages, analyserPhoto } from './photos.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { CATEGORIES, categorie, devinerCategorie, categoriesPourSite } from '../../assistant/categories.mjs';
import { ficheComplete, mesurer, identifiantProduit, correspondance, autreVersion, presse, sansAccents } from '../../assistant/enquete.mjs';
import { appelerEtage } from './ia.mjs';
import { classerSorties, mediasQuiOntTeste } from './sorties.mjs';
import { lirePrix, appliquerPrix, lireFiches, appliquerFiches } from './prix-lancement.mjs';

const lireJSON = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };
const ecrireJSON = async (f, x) => { await writeFile(f, JSON.stringify(x) + '\n'); };
const jour = () => new Date().toISOString().slice(0, 10);

// Une fiche n'a rien a faire dans un rayon qui n'est pas le sien : voiture « hybride » chez les appareils photo, voiture thermique chez les electriques, boitier multimedia chez les televiseurs.
export const trieur = () => (cat, f) => {
  const t = `${f.nom} ${f.specs?.type || ''} ${f.resume || ''}`;
  if (cat === 'appareil-photo') return !/\b(suv|citadine|berline|crossover|phev|hybride rechargeable)\b/i.test(t) && !/^(smartphone|photophone|phablet)/i.test(f.specs?.type || '');
  if (cat === 'voiture-electrique') return /[ée]lectrique/i.test(t) || !/hybrid|thermique|essence|gpl|\bv[68]\b/i.test(t);
  if (cat === 'tv') return !/cl[ée] hdmi|\b(apple tv|tv stick|tv box|chromecast)\b/i.test(t);
  return true;
};

export async function majCatalogue({ racine, dossierDonnees, etat, reglages, journal, tempsRestant, produitsArticles = [] }) {
  const R = { parPassage: 4, maxParJour: 140, tavilyParJour: 12, rafraichirApresJours: 45, ...(reglages.catalogue || {}) };
  const dossier = join(dossierDonnees, 'catalogue');
  await mkdir(dossier, { recursive: true });
  const E = etat.catalogue = { file: [], echecs: {}, classements: {}, jour: '', n: 0, tavily: 0, ...(etat.catalogue || {}) };
  if (E.jour !== jour()) Object.assign(E, { jour: jour(), n: 0, tavily: 0 });

  // Fiches existantes, par categorie
  const fiches = {};
  for (const c of CATEGORIES) fiches[c.id] = await lireJSON(join(dossier, `${c.id}.json`), []);
  const existe = (nom, cat) => (fiches[cat] || []).some(f => f.id === identifiantProduit(nom) || correspondance(nom, f.nom) >= 0.9 && correspondance(f.nom, nom) >= 0.9);
  const enFile = (nom, cat) => E.file.some(x => x.cat === cat && identifiantProduit(x.nom) === identifiantProduit(nom));
  const ajouter = (nom, cat, origine, prioritaire = false) => {
    nom = String(nom || '').replace(/\s+/g, ' ').trim();
    if (!nom || nom.length < 3 || nom.split(' ').length < 2 || !categorie(cat) || existe(nom, cat) || enFile(nom, cat) || (E.echecs[identifiantProduit(nom)] || 0) >= 2 || E.absents?.[identifiantProduit(nom)]) return false;
    const x = { nom, cat, origine, ajoute: new Date().toISOString() };
    if (prioritaire) E.file.unshift(x); else E.file.push(x);
    return true;
  };

  // 1. Produits de depart (une seule fois)
  if (!E.depart) {
    const depart = await lireJSON(join(racine, 'config/produits-depart.json'), {});
    let n = 0;
    // on alterne les categories pour que le comparateur se remplisse partout en meme temps
    const listes = Object.entries(depart).filter(([k]) => !k.startsWith('_'));
    for (let i = 0; i < 20; i++) for (const [cat, noms] of listes) if (noms[i] && ajouter(noms[i], cat, 'depart')) n++;
    E.depart = jour();
    journal.push(`Catalogue : ${n} produits de départ mis en file`);
  }

  // 2. Produits cites dans les nouveaux articles (prioritaires : on en parle maintenant)
  for (const p of produitsArticles) {
    const cat = categorie(p.categorieId)?.id || devinerCategorie(`${p.categorie || ''} ${p.nom}`);
    if (cat) ajouter(p.marque && !sansAccents(p.nom).includes(sansAccents(p.marque)) ? `${p.marque} ${p.nom}` : p.nom, cat, 'article', true);
  }

  // 3. Classements et tests de la presse : une categorie par passage, chacune au plus une fois par jour
  const aRegarder = CATEGORIES.filter(c => E.classements[c.id] !== jour()).sort((a, b) => (fiches[a.id].length - fiches[b.id].length));
  if (aRegarder.length && tempsRestant() && E.n < R.maxParJour) {
    const c = aRegarder[0];
    E.classements[c.id] = jour();
    try {
      const titres = [...await presse(`meilleur ${c.singulier} ${new Date(Date.now() - 45 * 864e5).getFullYear()}`), ...await presse(`test ${c.singulier}`)].map(t => t.titre).filter((t, i, l) => l.indexOf(t) === i).slice(0, 30);
      if (titres.length) {
        const r = await appelerEtage(reglages, 'outil', `On te donne des titres d'articles de la presse française sur les ${c.nom.toLowerCase()}.
Extrais les modèles PRÉCIS de produits cités (nom commercial complet avec la marque, ex. « Samsung Galaxy S26 Ultra »), uniquement de la catégorie ${c.nom}, sortis depuis 2024 et DÉJÀ commercialisés en France (pas de rumeur ni de modèle seulement annoncé ou attendu).
Ignore les noms vagues (« iPhone », « un smartphone Xiaomi »). Réponds en JSON : {"produits":["..."]}`, titres.join('\n'), 600);
        let n = 0;
        for (const nom of (Array.isArray(r?.produits) ? r.produits : []).slice(0, 12)) if (ajouter(String(nom), c.id, 'presse')) n++;
        if (n) journal.push(`Catalogue : ${n} nouveau(x) produit(s) repéré(s) dans la presse (${c.nom})`);
      }
    } catch (e) { journal.push(`Catalogue (classements) : ${e.message}`); }
  }

  // 4. Fiches : enquete + IA, quelques-unes par passage
  const demander = (systeme, utilisateur, max) => appelerEtage(reglages, 'moyen', systeme, utilisateur, max);
  let faites = 0;
  // une fiche remplie avec la page d'une autre version (Xiaomi 18 / Xiaomi 18 Fold) est refaite de zéro, sans garder ses anciennes valeurs
  const melangee = f => (f.sources || []).some(s => /^(Wikip|GSMArena)/i.test(s.nom || '') && autreVersion(f.nom, s.titre || ''));
  for (const c of CATEGORIES) for (const f of fiches[c.id]) if (melangee(f) && (E.echecs[f.id] || 0) < 2 && !enFile(f.nom, c.id)) E.file.unshift({ nom: f.nom, cat: c.id, origine: 'rafraichissement' });
  // un produit à venir change vite : relu chaque semaine, et tout de suite si on ne sait pas encore s'il est annoncé par la marque ou seulement une rumeur
  E.avenirVus = E.avenirVus || {};
  const an = `${new Date().getFullYear()}`, perime = d => Date.parse(d || 0) < Date.now() - 7 * 864e5;
  // « sorti en 2026 » sans mois, sans prix vérifié et sans test : on relit une fois, c'est souvent une rumeur mal datée
  const douteux = f => !f.aVenir && f.specs?.sortie === an && !f.prixSource && f.note === null && mediasQuiOntTeste(f) < 3;
  const aRelire = CATEGORIES.flatMap(c => fiches[c.id].filter(f => !enFile(f.nom, c.id) && (f.aVenir ? perime(E.avenirVus[f.id]) && (typeof f.officiel !== 'boolean' || perime(f.majLe)) : douteux(f) && perime(E.avenirVus[`date:${f.id}`]))).map(f => ({ f, cat: c.id })))[0];
  if (aRelire) { E.avenirVus[aRelire.f.aVenir ? aRelire.f.id : `date:${aRelire.f.id}`] = new Date().toISOString(); E.file.unshift({ nom: aRelire.f.nom, cat: aRelire.cat, origine: 'rafraichissement' }); }
  while (faites < R.parPassage && E.n < R.maxParJour && tempsRestant()) {
    let x = E.file.shift();
    if (!x) {
      // file vide : d'abord les fiches jamais mesurées ou à trous, les mieux notées en premier, puis les plus anciennes
      // (seulement tant qu'il reste des recherches web aujourd'hui : sans elles, la fiche ne serait pas mieux remplie)
      // un produit récent sans prix passe avant tout le reste (deux essais au plus)
      E.prixEssais = E.prixEssais || {}; const ilYaDeuxAns = `${new Date().getFullYear() - 1}`;
      const sansPrix = f => !f.aVenir && typeof f.specs?.prix !== 'number' && String(f.specs?.sortie || '') >= ilYaDeuxAns && (E.prixEssais[f.id] || 0) < 2;
      const trous = E.tavily >= R.tavilyParJour || !process.env.TAVILY_API_KEY ? [] : CATEGORIES.flatMap(c => fiches[c.id].map(f => ({ f, cat: c.id }))).filter(({ f }) => (!f.attendues || sansPrix(f)) && !(E.echecs[f.id] >= 1)).sort((a, b) => sansPrix(b.f) - sansPrix(a.f) || (a.f.confiance === 'élevée') - (b.f.confiance === 'élevée') || (b.f.note ?? 0) - (a.f.note ?? 0));
      const vieilles = trous.length ? trous : CATEGORIES.flatMap(c => fiches[c.id].map(f => ({ f, cat: c.id }))).filter(({ f }) => Date.now() - Date.parse(f.majLe || 0) > R.rafraichirApresJours * 864e5)
        .sort((a, b) => Date.parse(a.f.majLe || 0) - Date.parse(b.f.majLe || 0));
      if (!vieilles.length) break;
      E.prixEssais[vieilles[0].f.id] = (E.prixEssais[vieilles[0].f.id] || 0) + 1;
      x = { nom: vieilles[0].f.nom, cat: vieilles[0].cat, origine: 'rafraichissement' };
    }
    try {
      // une fiche ne doit jamais bloquer le robot (le travail GitHub est coupe a 30 minutes)
      const fiche = await Promise.race([
        ficheComplete(x.nom, x.cat, demander, { tavilyCle: E.tavily < R.tavilyParJour ? process.env.TAVILY_API_KEY : '' }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('trop long (plus de 140 s), reessai plus tard')), 140000))
      ]);
      if (fiche.tavily) E.tavily++;
      fiche.origine = x.origine;
      const liste = fiches[x.cat];
      const i = liste.findIndex(f => f.id === fiche.id || f.id === identifiantProduit(x.nom));
      if (i >= 0) {
        // une mise à jour complète la fiche, elle ne lui retire jamais une information
        const cf = categorie(x.cat), avant = liste[i]; if (!melangee(avant)) { fiche.specs = { ...avant.specs, ...fiche.specs }; if (/^\d{4}$/.test(fiche.specs.sortie) && /^\d{4}-/.test(avant.specs?.sortie)) fiche.specs.sortie = avant.specs.sortie; if (avant.aVenir) fiche.aVenir = true; }   // une année seule ne remplace pas un mois précis
        Object.assign(fiche, mesurer(cf, fiche.specs), { id: avant.id, nom: avant.nom, manquants: cf.specs.filter(k => fiche.specs[k.cle] === undefined).map(k => k.nom), ajouteLe: avant.ajouteLe }); if (!fiche.image && avant.image) fiche.image = avant.image;
        liste[i] = fiche;
      } else { fiche.ajouteLe = fiche.majLe; liste.push(fiche); }
      journal.push(`Catalogue : fiche ${x.origine === 'rafraichissement' ? 'mise à jour' : 'créée'} pour ${fiche.nom} (${categorie(x.cat).nom}, note ${fiche.note ?? '—'}, confiance ${fiche.confiance})`);
    } catch (e) {
      const id = identifiantProduit(x.nom);
      E.echecs[id] = (E.echecs[id] || 0) + 1;
      if (E.echecs[id] < 2) E.file.push(x);   // on reessaiera plus tard (une seule fois)
      journal.push(`Catalogue : ${x.nom} : ${e.message}`);
      if (/saturée|quota|429/i.test(e.message)) break;
    }
    faites++; E.n++;
  }
  E.file = E.file.slice(0, 1500);
  E.echecs = Object.fromEntries(Object.entries(E.echecs).slice(-1500));

  // Prix de lancement verifies avec leur source : ils passent toujours devant
  const verifies = await lirePrix(racine), fichesVerifiees = await lireFiches(racine);
  for (const c of CATEGORIES) { appliquerFiches(c.id, fiches[c.id], fichesVerifiees); appliquerPrix(c.id, fiches[c.id], verifies); }

  // Un nom vague (« iPhone (gamme) ») ou un accessoire rangé avec les téléphones n'a pas sa place ici. Puis on sépare ce qui est sorti, à venir ou inexistant (sorties.mjs).
  E.absents = Object.fromEntries(Object.entries(E.absents || {}).filter(([, d]) => Date.parse(d) > Date.now() - 60 * 864e5));
  for (const c of CATEGORIES) {
    fiches[c.id] = fiches[c.id].filter(f => !/\((gamme|s[ée]rie)\)/i.test(f.nom) && !/^(apple )?iphone$/i.test(f.nom.trim()) && !(c.id === 'smartphone' && /\b(enco|buds|earbuds|airpods|watch|band|pad)\b/i.test(f.nom)));
    const absents = classerSorties(c.id, fiches[c.id]); if (!absents.length) continue;
    for (const id of absents) E.absents[id] = jour();
    fiches[c.id] = fiches[c.id].filter(f => !absents.includes(f.id)); journal.push(`Catalogue : retiré, ces produits n'existent pas : ${absents.join(', ')}`);
  }

  // Une photo pour chaque produit : d'abord les rayons qui n'en ont aucune, puis les produits les plus récents. Le nom exact doit figurer sur la page de la photo.
  try { const n = await photosProduits(fiches, tempsRestant); if (n) journal.push(`Catalogue : ${n} photo(s) de produit trouvée(s)`); } catch (e) { journal.push(`Catalogue, photos : ${e.message}`); }

  // 5. Ecriture : fichiers par categorie + index leger + categories pour le site
  const index = [], ranger = trieur();
  for (const c of CATEGORIES) {
    const liste = fiches[c.id].filter(f => ranger(c.id, f)).sort((a, b) => (b.note ?? -1) - (a.note ?? -1));
    await ecrireJSON(join(dossier, `${c.id}.json`), liste);
    // photos d'un autre sujet, reperees a la main (config/reglages.json, images.refusees)
    for (const f of liste) if ((reglages.images?.refusees || []).some(x => (f.image?.url || '').includes(x))) delete f.image;
    for (const f of liste) index.push({ id: f.id, nom: f.nom, marque: f.marque, categorie: c.id, gamme: f.gamme, note: f.note, prix: typeof f.specs?.prix === 'number' ? f.specs.prix : null, sortie: f.specs?.sortie || '', image: f.image?.url || '', confiance: f.confiance, majLe: f.majLe, ...(f.aVenir ? { aVenir: true } : {}) });
  }
  await ecrireJSON(join(dossier, 'index.json'), index);
  await ecrireJSON(join(dossierDonnees, 'categories.json'), categoriesPourSite().map(c => ({ ...c, nombre: fiches[c.id].length })));
  return { fiches: index.length, faites, enFile: E.file.length };
}

const nu = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
async function photosProduits(fiches, tempsRestant, max = 40) {
  const sans = Object.entries(fiches).map(([cat, l]) => ({ cat, avec: l.filter(f => f.image?.url).length, l: l.filter(f => !f.image?.url && !(Date.parse(f.photoEssai) > Date.now() - 15 * 864e5)).sort((a, b) => String(b.specs?.sortie || '').localeCompare(String(a.specs?.sortie || ''))) })).sort((a, b) => a.avec - b.avec);
  const file = []; for (let k = 0; file.length < max && sans.some(c => c.l[k]); k++) for (const c of sans) if (c.l[k] && file.length < max) file.push(c.l[k]);   // un produit de chaque rayon, à tour de rôle
  let n = 0;
  for (let i = 0; i < file.length && tempsRestant(); i += 5) await Promise.all(file.slice(i, i + 5).map(async f => {
    f.photoEssai = new Date().toISOString(); const nom = nu(f.nom).startsWith(nu(f.marque)) ? f.nom : `${f.marque || ''} ${f.nom}`.trim(), cles = nu(f.nom).split(/[^a-z0-9]+/).filter(m => m.length > 1 && m !== nu(f.marque));
    for (const b of await bingImages(nom, 14)) {
      const cible = nu(`${b.titre} ${decodeURIComponent(String(b.url).replace(/%(?![0-9a-f]{2})/gi, ' '))} ${b.lien}`).replace(/[^a-z0-9]+/g, ' '), colle = cible.replace(/ /g, ''); if (!cles.length || !cles.every(m => /\d/.test(m) ? new RegExp(`(^| |[a-z])${m}( |$|[a-z])`).test(cible) || colle.includes(cles.join('')) : cible.includes(m))) continue;
      const x = await analyserPhoto(b.url); if (!x || x.texte || x.largeur && x.largeur < 700) continue;
      f.image = { url: b.url, credit: `Photo : ${b.media}`, lien: b.lien }; n++; break;
    }
  }));
  return n;
}
