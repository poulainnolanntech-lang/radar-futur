// Contrôle des données avant l'envoi : tous les fichiers JSON doivent se lire, et le site ne doit pas se vider d'un coup.
//   node robot/controle.mjs                (code 1 si quelque chose ne va pas)
//   node robot/controle.mjs --illisibles   (liste les fichiers abîmés, un par ligne)
import { readFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const RACINE = fileURLToPath(new URL('..', import.meta.url)), D = join(RACINE, 'site/data');
const fichiers = (await readdir(D, { recursive: true })).filter(f => f.endsWith('.json')).map(f => join('site/data', f));
const abimes = [], donnees = {};
for (const f of fichiers) { try { donnees[f] = JSON.parse(await readFile(join(RACINE, f), 'utf8')); } catch (e) { abimes.push([f, e.message]); } }
if (process.argv.includes('--illisibles')) { for (const [f] of abimes) console.log(f); process.exit(0); }
for (const [f, m] of abimes) console.error(`! ${f} est illisible : ${m}`);
let vide = false;
for (const f of ['site/data/articles.json', 'site/data/catalogue/index.json', 'site/data/tests.json']) {
  let avant = 0; try { avant = JSON.parse(execFileSync('git', ['show', `HEAD:${f}`], { cwd: RACINE, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })).length; } catch { /* nouveau fichier */ }
  const n = Array.isArray(donnees[f]) ? donnees[f].length : 0;
  if (avant > 40 && n < avant / 2) { vide = true; console.error(`! ${f} passe de ${avant} à ${n} éléments`); }
}
if (abimes.length || vide) process.exit(1);
console.log(`Données contrôlées : ${fichiers.length} fichiers lisibles.`);
