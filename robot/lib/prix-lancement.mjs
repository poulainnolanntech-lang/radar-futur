// PRIX DE LANCEMENT VERIFIES (config/prix-lancement.json)
// Prix public francais releve dans un article ou un communique, avec son adresse. Il passe toujours devant ce que l'IA a compris.
// Sans source, un prix reste vide : on n'en invente jamais.
//   "categorie/identifiant": { "prix": 1479, "nom": "Nom de la source", "url": "https://...", "sortie": "2026-09" (facultatif, corrige la date) }
//   node robot/lib/prix-lancement.mjs   applique la liste aux fiches deja en ligne
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { categorie } from '../../assistant/categories.mjs';
import { mesurer } from '../../assistant/enquete.mjs';

export const lirePrix = async racine => { try { return JSON.parse(await readFile(join(racine, 'config/prix-lancement.json'), 'utf8')); } catch { return {}; } };

export function appliquerPrix(cat, liste, table) {
  let n = 0; const c = categorie(cat);
  for (const f of liste) {
    const p = table[`${cat}/${f.id}`];
    if (!p || !(p.prix > 0) || !/^https:\/\//.test(p.url || '')) {
      // la source ne vaut que pour le prix qu'elle a donne
      delete f.prixSource;
      continue;
    }
    f.specs = { ...f.specs, prix: p.prix, ...(p.sortie ? { sortie: p.sortie } : {}) };
    f.prixSource = { nom: p.nom, url: p.url };
    if (Array.isArray(f.manquants)) f.manquants = f.manquants.filter(m => !/^prix/i.test(m) && !(p.sortie && /^(sortie|date de sortie)$/i.test(m)));
    if (c && f.attendues) Object.assign(f, mesurer(c, f.specs));
    n++;
  }
  return n;
}

// FICHES VERIFIEES (config/fiches-verifiees.json) : caracteristiques relevees chez la marque ou dans la presse, avec leurs adresses.
// Elles passent devant ce que l'IA a compris. Meme cle que les prix ; `seulesSources` remplace les sources, `refuserImage` ecarte la photo d'un autre modele.
export const lireFiches = async racine => { try { return JSON.parse(await readFile(join(racine, 'config/fiches-verifiees.json'), 'utf8')); } catch { return {}; } };

export function appliquerFiches(cat, liste, table) {
  let n = 0; const c = categorie(cat);
  for (const f of liste) {
    const v = table[`${cat}/${f.id}`]; if (!c || !v?.sources?.length) continue;
    f.specs = { ...f.specs, ...v.specs };
    for (const k of ['resume', 'pointsForts', 'pointsFaibles', 'pourQui', 'verdict']) if (v[k]) f[k] = v[k];
    const deja = new Set(v.sources.map(s => s.url)); f.sources = [...v.sources, ...(v.seulesSources ? [] : (f.sources || []).filter(s => !deja.has(s.url)))];
    if (v.refuserImage && new RegExp(v.refuserImage, 'i').test(`${f.image?.url || ''} ${f.image?.lien || ''}`)) delete f.image;
    Object.assign(f, mesurer(c, f.specs), { manquants: c.specs.filter(s => f.specs[s.cle] === undefined).map(s => s.nom) });
    n++;
  }
  return n;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const racine = join(dirname(fileURLToPath(import.meta.url)), '../..'), dossier = join(racine, 'site/data/catalogue'), table = await lirePrix(racine), verifiees = await lireFiches(racine);
  const index = JSON.parse(await readFile(join(dossier, 'index.json'), 'utf8')); let n = 0, m = 0; const vus = new Set();
  for (const cat of new Set([...Object.keys(table), ...Object.keys(verifiees)].map(k => k.split('/')[0]))) {
    const f = join(dossier, `${cat}.json`), liste = JSON.parse(await readFile(f, 'utf8')); m += appliquerFiches(cat, liste, verifiees); n += appliquerPrix(cat, liste, table);
    for (const x of liste) if (table[`${cat}/${x.id}`]) { vus.add(`${cat}/${x.id}`); const i = index.find(y => y.id === x.id && y.categorie === cat); if (i) { i.prix = x.specs.prix; i.sortie = x.specs.sortie || ''; } }
    for (const x of liste) if (verifiees[`${cat}/${x.id}`]) { const i = index.find(y => y.id === x.id && y.categorie === cat); if (i) Object.assign(i, { sortie: x.specs.sortie || '', confiance: x.confiance, image: x.image?.url || '' }); }
    await writeFile(f, JSON.stringify(liste) + '\n');
  }
  await writeFile(join(dossier, 'index.json'), JSON.stringify(index) + '\n');
  console.log(`${n} prix appliqués sur ${Object.keys(table).length}, ${m} fiches vérifiées sur ${Object.keys(verifiees).length}`); for (const k of Object.keys(table)) if (!vus.has(k)) console.log('fiche absente :', k);
}
