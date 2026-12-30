// Applique une decision de l'administrateur.
// Utilisation : node robot/decider.mjs "RADAR valider <id>"
// Actions : valider, rejeter (articles en attente), une, retirer (articles publies).
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOSSIER = process.env.RADAR_DONNEES || join(RACINE, 'site/data');
const lire = async f => JSON.parse(await readFile(join(DOSSIER, f), 'utf8').catch(() => '[]'));
const ecrire = (f, d) => writeFile(join(DOSSIER, f), JSON.stringify(d, null, 1) + '\n');

const consigne = (process.argv[2] || process.env.CONSIGNE || '').trim();
const m = consigne.match(/^RADAR\s+(valider|rejeter|une|retirer)\s+([a-f0-9]{10})$/i);
if (!m) { console.log(`Consigne non reconnue : "${consigne}"`); process.exit(2); }
const [, action, id] = [m[0], m[1].toLowerCase(), m[2]];

const publies = await lire('articles.json');
let attente = await lire('en-attente.json');

if (action === 'valider' || action === 'rejeter') {
  const art = attente.find(a => a.id === id);
  if (!art) { console.log(`Article ${id} introuvable dans la file d'attente.`); process.exit(3); }
  attente = attente.filter(a => a.id !== id);
  if (action === 'valider') {
    const { aVerifier, recuLe, ...propre } = art;
    propre.valideLe = new Date().toISOString();
    propre.date = propre.valideLe; // date de mise en ligne sur le site
    publies.push(propre);
    publies.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  }
  await ecrire('en-attente.json', attente);
  await ecrire('articles.json', publies);
} else {
  const art = publies.find(a => a.id === id);
  if (!art) { console.log(`Article ${id} introuvable parmi les articles publiés.`); process.exit(3); }
  if (action === 'une') art.niveau = 'exceptionnel';
  if (action === 'retirer') {
    // noté dans les réglages : un passage du robot commencé avant la décision ne peut pas remettre l'article en ligne
    const f = join(RACINE, 'config/reglages.json'), t = await readFile(f, 'utf8');
    if (!t.includes(`"${id}"`)) await writeFile(f, t.replace(/("retires": \[)(\s*)(\]?)/, (_, d, e, fin) => fin ? `${d}"${id}"]` : `${d}${e}"${id}",${e || ' '}`));
    JSON.parse(await readFile(f, 'utf8'));
  }
  await ecrire('articles.json', action === 'retirer' ? publies.filter(a => a.id !== id) : publies);
}
console.log(`Fait : ${action} ${id}`);
